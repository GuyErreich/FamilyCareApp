#!/usr/bin/env bash
# Sync Cloudflare Pages project environment variables from GitHub secrets.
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

require_env \
  CLOUDFLARE_API_TOKEN \
  CLOUDFLARE_ACCOUNT_ID \
  CLOUDFLARE_PAGES_PROJECT_NAME \
  VITE_SUPABASE_URL \
  VITE_SUPABASE_ANON_KEY

VITE_VAPID_PUBLIC_KEY="${VITE_VAPID_PUBLIC_KEY:-${VAPID_PUBLIC_KEY:-}}"
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_PAGES_PROJECT_NAME
export VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY VITE_VAPID_PUBLIC_KEY

node --input-type=module <<'NODEEOF'
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const projectName = process.env.CLOUDFLARE_PAGES_PROJECT_NAME;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const viteSupabaseUrl = process.env.VITE_SUPABASE_URL;
const viteSupabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
const viteVapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY ?? "";

if (!accountId || !projectName || !apiToken || !viteSupabaseUrl || !viteSupabaseAnonKey) {
  throw new Error("Missing Cloudflare Pages sync configuration.");
}

const authHeaders = {
  Authorization: `Bearer ${apiToken}`,
  "Content-Type": "application/json",
};

const envVar = (value) => ({ type: "plain_text", value });

const buildEnvVars = () => {
  const vars = {
    VITE_SUPABASE_URL: envVar(viteSupabaseUrl),
    VITE_SUPABASE_ANON_KEY: envVar(viteSupabaseAnonKey),
  };
  if (viteVapidPublicKey) {
    vars.VITE_VAPID_PUBLIC_KEY = envVar(viteVapidPublicKey);
  }
  return vars;
};

const url = new URL(
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${encodeURIComponent(projectName)}`,
);

const getResponse = await fetch(url, { headers: authHeaders });
if (!getResponse.ok) {
  throw new Error(`Cloudflare project fetch failed: HTTP ${getResponse.status} ${await getResponse.text()}`);
}

const getBody = await getResponse.json();
if (!getBody.success) {
  throw new Error(`Cloudflare project fetch failed: ${JSON.stringify(getBody.errors ?? getBody)}`);
}

const project = getBody.result;
const envVars = buildEnvVars();

const deploymentConfigs = {
  ...(project.deployment_configs ?? {}),
  production: {
    ...(project.deployment_configs?.production ?? {}),
    env_vars: {
      ...(project.deployment_configs?.production?.env_vars ?? {}),
      ...envVars,
    },
  },
  preview: {
    ...(project.deployment_configs?.preview ?? {}),
    env_vars: {
      ...(project.deployment_configs?.preview?.env_vars ?? {}),
      ...envVars,
    },
  },
};

const patchResponse = await fetch(url, {
  method: "PATCH",
  headers: authHeaders,
  body: JSON.stringify({ deployment_configs: deploymentConfigs }),
});

if (!patchResponse.ok) {
  throw new Error(`Cloudflare env sync failed: HTTP ${patchResponse.status} ${await patchResponse.text()}`);
}

const patchBody = await patchResponse.json();
if (!patchBody.success) {
  throw new Error(`Cloudflare env sync failed: ${JSON.stringify(patchBody.errors ?? patchBody)}`);
}

const syncedKeys = Object.keys(envVars).join(", ");
console.log(`Cloudflare Pages env vars synced for ${projectName}: ${syncedKeys}`);
NODEEOF
