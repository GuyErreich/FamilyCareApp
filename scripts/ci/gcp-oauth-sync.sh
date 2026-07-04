#!/usr/bin/env bash
# Merge required OAuth redirect URIs and JavaScript origins into GCP Web OAuth client.
# Requires gcloud auth (google-github-actions/auth in CI) or GCP_SERVICE_ACCOUNT_JSON locally.
set -euo pipefail

require_env() {
  local missing=""
  for key in "$@"; do
    if [[ -z "${!key:-}" ]]; then
      missing="$missing $key"
    fi
  done
  if [[ -n "$missing" ]]; then
    echo "Missing required environment variables:$missing"
    exit 1
  fi
}

require_env GCP_PROJECT_ID DEPLOY_SITE_URL VITE_SUPABASE_URL

OAUTH_CLIENT_ID="${GCP_OAUTH_CLIENT_ID:-${GOOGLE_CLIENT_ID:-}}"
if [[ -z "$OAUTH_CLIENT_ID" ]]; then
  echo "Missing GCP_OAUTH_CLIENT_ID or GOOGLE_CLIENT_ID"
  exit 1
fi

# Normalize site URL (no trailing slash)
DEPLOY_SITE_URL="${DEPLOY_SITE_URL%/}"
SUPABASE_CALLBACK="${VITE_SUPABASE_URL%/}/auth/v1/callback"
LOCAL_SUPABASE_CALLBACK="http://127.0.0.1:54321/auth/v1/callback"

if ! ACCESS_TOKEN="$(gcloud auth print-access-token --project="$GCP_PROJECT_ID" 2>/dev/null)"; then
  if [[ -n "${GCP_SERVICE_ACCOUNT_JSON:-}" ]]; then
    KEY_FILE="$(mktemp)"
    trap 'rm -f "$KEY_FILE"' EXIT
    printf '%s' "$GCP_SERVICE_ACCOUNT_JSON" >"$KEY_FILE"
    gcloud auth activate-service-account --key-file="$KEY_FILE" --project="$GCP_PROJECT_ID" >/dev/null
    ACCESS_TOKEN="$(gcloud auth print-access-token --project="$GCP_PROJECT_ID")"
  else
    echo "GCP authentication required. Run in CI or set GCP_SERVICE_ACCOUNT_JSON."
    exit 1
  fi
fi

export ACCESS_TOKEN GCP_PROJECT_ID OAUTH_CLIENT_ID DEPLOY_SITE_URL SUPABASE_CALLBACK LOCAL_SUPABASE_CALLBACK

node --input-type=module <<'NODEEOF'
const accessToken = process.env.ACCESS_TOKEN;
const projectId = process.env.GCP_PROJECT_ID;
const clientId = process.env.OAUTH_CLIENT_ID;
const deploySiteUrl = process.env.DEPLOY_SITE_URL;
const supabaseCallback = process.env.SUPABASE_CALLBACK;
const localSupabaseCallback = process.env.LOCAL_SUPABASE_CALLBACK;

const requiredOrigins = [
  deploySiteUrl,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const requiredRedirects = [supabaseCallback, localSupabaseCallback];

const mergeUnique = (existing, required) =>
  [...new Set([...(existing ?? []), ...required].filter(Boolean))];

const authHeaders = {
  Authorization: \`Bearer \${accessToken}\`,
  "Content-Type": "application/json",
};

async function tryOAuthClientApi() {
  const name = \`projects/\${projectId}/locations/global/oauthClients/\${clientId}\`;
  const url = \`https://oauthclient.googleapis.com/v1/\${name}\`;

  let current = {};
  const getRes = await fetch(url, { headers: authHeaders });
  if (getRes.ok) {
    current = await getRes.json();
  } else if (getRes.status !== 404) {
    const text = await getRes.text();
    console.warn(\`oauthclient.googleapis.com GET failed (\${getRes.status}): \${text}\`);
  }

  const patchBody = {
    allowedJavascriptOrigins: mergeUnique(current.allowedJavascriptOrigins, requiredOrigins),
    allowedRedirectUris: mergeUnique(current.allowedRedirectUris, requiredRedirects),
  };

  const patchRes = await fetch(url, {
    method: "PATCH",
    headers: authHeaders,
    body: JSON.stringify(patchBody),
  });

  if (patchRes.ok) {
    console.log("GCP OAuth client updated via oauthclient.googleapis.com");
    console.log("JavaScript origins:", patchBody.allowedJavascriptOrigins.join(", "));
    console.log("Redirect URIs:", patchBody.allowedRedirectUris.join(", "));
    return true;
  }

  const patchText = await patchRes.text();
  console.warn(\`oauthclient.googleapis.com PATCH failed (\${patchRes.status}): \${patchText}\`);
  return false;
}

async function tryOAuth2V2Api() {
  const url = \`https://oauth2.googleapis.com/v2/clients/\${encodeURIComponent(clientId)}\`;
  const getRes = await fetch(url, { headers: authHeaders });
  let current = {};
  if (getRes.ok) {
    current = await getRes.json();
  } else if (getRes.status !== 404) {
    console.warn(\`oauth2 v2 GET failed (\${getRes.status}): \${await getRes.text()}\`);
  }

  const patchBody = {
    javascript_origins: mergeUnique(current.javascript_origins, requiredOrigins),
    redirect_uris: mergeUnique(current.redirect_uris, requiredRedirects),
  };

  const patchRes = await fetch(url, {
    method: "PATCH",
    headers: authHeaders,
    body: JSON.stringify(patchBody),
  });

  if (patchRes.ok) {
    console.log("GCP OAuth client updated via oauth2.googleapis.com/v2");
    console.log("JavaScript origins:", patchBody.javascript_origins.join(", "));
    console.log("Redirect URIs:", patchBody.redirect_uris.join(", "));
    return true;
  }

  console.warn(\`oauth2 v2 PATCH failed (\${patchRes.status}): \${await patchRes.text()}\`);
  return false;
}

const ok = (await tryOAuthClientApi()) || (await tryOAuth2V2Api());

if (!ok) {
  console.error("::error::Could not update GCP OAuth client programmatically.");
  console.error("Add these manually in Google Cloud Console → Credentials → OAuth Web client:");
  console.error("JavaScript origins:", requiredOrigins.join(", "));
  console.error("Redirect URIs:", requiredRedirects.join(", "));
  process.exit(1);
}
NODEEOF
