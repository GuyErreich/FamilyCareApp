#!/usr/bin/env bash
# Deploy hosted Supabase: migrations, edge function secrets, auth config, and functions.
# Used by GitHub Actions on push to dev; env vars come from repository secrets.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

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
  SUPABASE_ACCESS_TOKEN \
  SUPABASE_PROJECT_REF \
  SUPABASE_DB_PASSWORD \
  DEPLOY_SITE_URL \
  VAPID_PUBLIC_KEY \
  VAPID_PRIVATE_KEY \
  VAPID_SUBJECT \
  GOOGLE_CLIENT_ID \
  GOOGLE_CLIENT_SECRET

export SUPABASE_ACCESS_TOKEN
export SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID"
export SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET="$GOOGLE_CLIENT_SECRET"

# Auth URL config for config push (hosted deploy site)
DEPLOY_SITE_URL="${DEPLOY_SITE_URL%/}"
export SUPABASE_AUTH_SITE_URL="$DEPLOY_SITE_URL"

echo "Linking Supabase project: $SUPABASE_PROJECT_REF"
supabase link --project-ref "$SUPABASE_PROJECT_REF" --password "$SUPABASE_DB_PASSWORD"

echo "Pushing database migrations..."
supabase db push --linked

echo "Setting Edge Function secrets..."
supabase secrets set \
  VAPID_PUBLIC_KEY="$VAPID_PUBLIC_KEY" \
  VAPID_PRIVATE_KEY="$VAPID_PRIVATE_KEY" \
  VAPID_SUBJECT="$VAPID_SUBJECT" \
  GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID" \
  GOOGLE_CLIENT_SECRET="$GOOGLE_CLIENT_SECRET"

echo "Pushing Auth config (Google provider)..."
set +e
config_output="$(supabase config push --yes 2>&1)"
config_exit=$?
set -e
echo "$config_output"

if [[ $config_exit -ne 0 ]]; then
  if echo "$config_output" | grep -qE "Remote Auth config is up to date|Updating Auth service"; then
    if echo "$config_output" | grep -q "failed to read Storage config"; then
      echo "Note: Auth config applied; Storage step failed (known CLI bug) — continuing."
    else
      echo "config push failed (exit $config_exit)"
      exit "$config_exit"
    fi
  else
    echo "config push failed (exit $config_exit)"
    exit "$config_exit"
  fi
fi

echo "Deploying Edge Functions..."
supabase functions deploy on-shift-change refresh-google-calendar-token --project-ref "$SUPABASE_PROJECT_REF"

echo "Supabase deploy complete."
