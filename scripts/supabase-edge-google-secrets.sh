#!/usr/bin/env bash
# Push Google OAuth credentials to hosted Edge Function secrets (calendar token refresh).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

ENV_FILE="supabase/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE — copy supabase/.env.example and fill in Google credentials."
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID:-}" ]]; then
  echo "Set SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID in $ENV_FILE"
  exit 1
fi

if [[ -z "${SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET:-}" ]]; then
  echo "Set SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET in $ENV_FILE"
  exit 1
fi

if [[ ! -f supabase/.temp/project-ref ]]; then
  echo "Not linked to a hosted project. Run: supabase link --project-ref <ref>"
  exit 1
fi

echo "Setting Google OAuth secrets for Edge Functions..."
supabase secrets set \
  GOOGLE_CLIENT_ID="$SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID" \
  GOOGLE_CLIENT_SECRET="$SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET"

echo "Done."
