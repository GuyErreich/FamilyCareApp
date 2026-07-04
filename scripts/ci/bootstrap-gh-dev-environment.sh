#!/usr/bin/env bash
# Create/update GitHub Environment dev and restrict deploy jobs to the dev branch.
# Idempotent — safe to re-run.
set -euo pipefail

REPO="${1:-GuyErreich/FamilyCareApp}"
DEPLOY_BRANCH="${2:-dev}"

if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI is required."
  exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "gh is not authenticated. Run: gh auth login"
  exit 1
fi

echo "Bootstrapping GitHub Environment '${DEPLOY_BRANCH}' on ${REPO}..."

if ! gh api --method PUT "repos/${REPO}/environments/${DEPLOY_BRANCH}" \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true' 2>"${TMPDIR:-/tmp}/gh-bootstrap.err"; then
  if grep -q 'Resource not accessible by personal access token' "${TMPDIR:-/tmp}/gh-bootstrap.err" 2>/dev/null; then
    cat "${TMPDIR:-/tmp}/gh-bootstrap.err" >&2
    echo "" >&2
    cat >&2 <<'EOF'
GitHub rejected the request: your token cannot manage deployment environments.

Fix (pick one):

1) Re-authenticate gh with a token that can admin the repo:
   gh auth login
   # or refresh scopes on an existing login:
   gh auth refresh -h github.com -s repo,admin:repo_hook,workflow

2) Fine-grained PAT (recommended): create at
   https://github.com/settings/personal-access-tokens/new
   Repository access: GuyErreich/FamilyCareApp
   Permissions:
     - Administration: Read and write
     - Actions: Read
     - Secrets: Read and write

3) Manual UI fallback (same result):
   GitHub → repo → Settings → Environments → dev
   → Deployment branches → Selected branches → add "dev"

Then re-run: task infra:bootstrap:github
EOF
    exit 1
  fi
  cat "${TMPDIR:-/tmp}/gh-bootstrap.err" >&2
  exit 1
fi

policies_json="$(gh api "repos/${REPO}/environments/${DEPLOY_BRANCH}/deployment-branch-policies" 2>/dev/null || echo '{}')"

policy_count="$(jq -r '(. // {}) | .total_count // 0' <<<"${policies_json}")"

has_branch="$(jq -r --arg branch "${DEPLOY_BRANCH}" \
  '(. // {}) | ((.branch_policies // .deployment_branch_policies) // []) | any(.type == "branch" and .name == $branch)' \
  <<<"${policies_json}")"

if [[ "$policy_count" == "0" || "$has_branch" != "true" ]]; then
  gh api --method POST "repos/${REPO}/environments/${DEPLOY_BRANCH}/deployment-branch-policies" \
    -f "name=${DEPLOY_BRANCH}" \
    -f type=branch
  echo "Added deployment branch policy: ${DEPLOY_BRANCH}"
else
  echo "Deployment branch policy '${DEPLOY_BRANCH}' already exists."
fi

echo ""
echo "Environment summary:"
gh api "repos/${REPO}/environments/${DEPLOY_BRANCH}" \
  | jq '{name, deployment_branch_policy, protection_rules}'

echo ""
echo "Deployment branch policies:"
gh api "repos/${REPO}/environments/${DEPLOY_BRANCH}/deployment-branch-policies" \
  | jq '(. // {}) | ((.branch_policies // .deployment_branch_policies) // []) | .[] | {id, name, type}'

echo ""
echo "Next: set secrets with task infra:print-secrets (or gh secret set --env ${DEPLOY_BRANCH} ...)"
