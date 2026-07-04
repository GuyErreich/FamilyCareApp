#!/usr/bin/env bash
# Print gh commands to bootstrap GitHub Environment dev + repo CI secrets.
# Does not read or print secret values.
set -euo pipefail

REPO="${1:-GuyErreich/FamilyCareApp}"
DEPLOY_BRANCH="${2:-dev}"

cat <<EOF
# --- GitHub Environment + branch deploy rule (once) ---
# Option A: idempotent script (recommended)
bash scripts/ci/bootstrap-gh-dev-environment.sh "${REPO}" "${DEPLOY_BRANCH}"

# Option B: manual gh api commands
gh api --method PUT "repos/${REPO}/environments/${DEPLOY_BRANCH}" \\
  -F 'deployment_branch_policy[protected_branches]=false' \\
  -F 'deployment_branch_policy[custom_branch_policies]=true'

gh api --method POST "repos/${REPO}/environments/${DEPLOY_BRANCH}/deployment-branch-policies" \\
  -f name='${DEPLOY_BRANCH}' \\
  -f type='branch'

# Verify environment + branch policy
gh api "repos/${REPO}/environments/${DEPLOY_BRANCH}" \\
  --jq '{name, deployment_branch_policy, protection_rules}'
gh api "repos/${REPO}/environments/${DEPLOY_BRANCH}/deployment-branch-policies"

# --- Repository secrets (PR CI — test.yml build) ---
gh secret set VITE_SUPABASE_URL       --body "<https://<ref>.supabase.co>" --repo "${REPO}"
gh secret set VITE_SUPABASE_ANON_KEY  --body "<anon-key>" --repo "${REPO}"

# --- Environment ${DEPLOY_BRANCH} secrets (deploy pipeline — push to ${DEPLOY_BRANCH} branch) ---
gh secret set SUPABASE_ACCESS_TOKEN      --env ${DEPLOY_BRANCH} --body "<supabase-access-token>" --repo "${REPO}"
gh secret set SUPABASE_DB_PASSWORD       --env ${DEPLOY_BRANCH} --body "<db-password>" --repo "${REPO}"
gh secret set SUPABASE_PROJECT_REF       --env ${DEPLOY_BRANCH} --body "<project-ref>" --repo "${REPO}"
gh secret set SUPABASE_SERVICE_ROLE_KEY  --env ${DEPLOY_BRANCH} --body "<service-role-key>" --repo "${REPO}"
gh secret set VITE_SUPABASE_URL          --env ${DEPLOY_BRANCH} --body "<https://<ref>.supabase.co>" --repo "${REPO}"
gh secret set VITE_SUPABASE_ANON_KEY     --env ${DEPLOY_BRANCH} --body "<anon-key>" --repo "${REPO}"
gh secret set VAPID_PUBLIC_KEY           --env ${DEPLOY_BRANCH} --body "<vapid-public>" --repo "${REPO}"
gh secret set VAPID_PRIVATE_KEY          --env ${DEPLOY_BRANCH} --body "<vapid-private>" --repo "${REPO}"
gh secret set VAPID_SUBJECT              --env ${DEPLOY_BRANCH} --body "mailto:you@example.com" --repo "${REPO}"
gh secret set GOOGLE_CLIENT_ID           --env ${DEPLOY_BRANCH} --body "<google-web-client-id>" --repo "${REPO}"
gh secret set GOOGLE_CLIENT_SECRET       --env ${DEPLOY_BRANCH} --body "<google-web-client-secret>" --repo "${REPO}"
gh secret set CLOUDFLARE_API_TOKEN          --env ${DEPLOY_BRANCH} --body "<cf-pages-token>" --repo "${REPO}"
gh secret set CLOUDFLARE_ACCOUNT_ID         --env ${DEPLOY_BRANCH} --body "<cf-account-id>" --repo "${REPO}"
gh secret set CLOUDFLARE_PAGES_PROJECT_NAME --env ${DEPLOY_BRANCH} --body "family-care-scheduler" --repo "${REPO}"
gh secret set DEPLOY_SITE_URL               --env ${DEPLOY_BRANCH} --body "https://<your>.pages.dev" --repo "${REPO}"
gh secret set GCP_PROJECT_ID                --env ${DEPLOY_BRANCH} --body "family-care-scheduler-dev" --repo "${REPO}"
gh secret set GCP_OAUTH_CLIENT_ID           --env ${DEPLOY_BRANCH} --body "<numeric-oauth-client-id>" --repo "${REPO}"
gh secret set GCP_SERVICE_ACCOUNT_JSON      --env ${DEPLOY_BRANCH} --body-file /path/to/key.json --repo "${REPO}"

# --- Verify secrets ---
gh secret list --repo "${REPO}"
gh secret list --env ${DEPLOY_BRANCH} --repo "${REPO}"
EOF
