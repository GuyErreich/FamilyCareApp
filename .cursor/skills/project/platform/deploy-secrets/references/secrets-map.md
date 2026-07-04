# Secrets map — GitHub control plane

GitHub is the **single secrets store**. On push to **`dev`**, Actions configure Supabase, Cloudflare Pages, and GCP OAuth URIs.

## Architecture

```mermaid
flowchart LR
  GH[GitHub Environment dev]
  GH --> Supa[supabase-deploy]
  GH --> GCP[gcp-oauth-sync]
  GH --> CF[cloudflare deploy + env sync]
  Supa --> Supabase
  GCP --> GoogleCloud
  CF --> Cloudflare
```

---

## Repository secrets (PR CI only)

Used by [test.yml](.github/workflows/test.yml) on every PR (no `environment: dev`):

| Secret | Purpose |
|--------|---------|
| `VITE_SUPABASE_URL` | Production build in CI |
| `VITE_SUPABASE_ANON_KEY` | Production build in CI |

Duplicate these on **`dev`** environment too if you prefer one list for deploy.

---

## Environment `dev` secrets (deploy pipeline)

Bootstrap environment + branch deploy rule:

```bash
task infra:bootstrap:github
# or: bash scripts/ci/bootstrap-gh-dev-environment.sh
```

Restricts jobs with `environment: dev` to the **`dev`** branch only. Then set secrets (see below).

**403 "Resource not accessible by personal access token"?** Your `gh` token lacks environment admin rights. Re-login with `gh auth login`, or use a fine-grained PAT with **Administration: Read and write** + **Actions: Read** + **Secrets: Read and write** on this repo. UI fallback: Settings → Environments → `dev` → Deployment branches → add `dev`.

| Secret | Configures |
|--------|------------|
| **Supabase** | |
| `SUPABASE_ACCESS_TOKEN` | Supabase CLI — classic PAT today; scoped PAT when available on your account |
| `SUPABASE_DB_PASSWORD` | Postgres password from project create |
| `SUPABASE_PROJECT_REF` | Optional — derived from `VITE_SUPABASE_URL` if unset |
| `SUPABASE_SERVICE_ROLE_KEY` | Smoke tests |
| `VITE_SUPABASE_URL` | Build, auth callback derivation, Supabase |
| `VITE_SUPABASE_ANON_KEY` | Build |
| `VAPID_PUBLIC_KEY` | Edge Function Web Push + Cloudflare `VITE_VAPID_PUBLIC_KEY` at build |
| `VAPID_PRIVATE_KEY` | Edge Function only — never `VITE_*` |
| `VAPID_SUBJECT` | e.g. `mailto:you@example.com` |
| `GOOGLE_CLIENT_ID` | Supabase Auth + Edge Function + GCP sync fallback |
| `GOOGLE_CLIENT_SECRET` | Supabase Auth + Edge Function |
| **Cloudflare** | |
| `CLOUDFLARE_API_TOKEN` | Pages API token |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID |
| `CLOUDFLARE_PAGES_PROJECT_NAME` | e.g. `family-care-scheduler` |
| `DEPLOY_SITE_URL` | Canonical app origin, e.g. `https://family-care-scheduler.pages.dev` (no trailing slash) |
| **GCP** | |
| `GCP_PROJECT_ID` | e.g. `family-care-scheduler-dev` |
| `GCP_OAUTH_CLIENT_ID` | Numeric OAuth client ID from GCP Console (optional if `GOOGLE_CLIENT_ID` set) |
| `GCP_SERVICE_ACCOUNT_JSON` | Service account key JSON with permission to update OAuth client |

---

## Bootstrap commands

**1. Environment + branch rule** (only `dev` branch can use deploy secrets):

```bash
task infra:bootstrap:github
```

**2. Print secret commands** (no values):

```bash
task infra:print-secrets
```

Set environment secrets:

```bash
REPO="GuyErreich/FamilyCareApp"

gh secret set SUPABASE_ACCESS_TOKEN --env dev --body "<token>" --repo "$REPO"
gh secret set DEPLOY_SITE_URL --env dev --body "https://your-app.pages.dev" --repo "$REPO"
# ... see print-gh-secret-commands.sh for full list
```

Safer for sensitive values:

```bash
read -s -p "Secret: " VAL; echo
gh secret set SUPABASE_SERVICE_ROLE_KEY --env dev --body "$VAL" --repo "$REPO"
unset VAL
```

Service account JSON file:

```bash
gh secret set GCP_SERVICE_ACCOUNT_JSON --env dev --body-file ./gcp-ci-key.json --repo "$REPO"
```

---

## What CI configures automatically

| Platform | Script | On each `dev` push |
|----------|--------|-------------------|
| **Supabase** | [supabase-deploy.sh](../../scripts/ci/supabase-deploy.sh) | Migrations, edge secrets, auth URLs (`DEPLOY_SITE_URL`), Google provider, functions |
| **GCP** | [gcp-oauth-sync.sh](../../scripts/ci/gcp-oauth-sync.sh) | Merge JS origins + redirect URIs on OAuth Web client |
| **Cloudflare** | [cloudflare-pages-sync.sh](../../scripts/ci/cloudflare-pages-sync.sh) | Pages env vars + deploy `web/dist` |

---

## One-time manual bootstrap (not in GitHub)

| Step | Where |
|------|-------|
| Create Supabase project | Supabase Dashboard |
| Create Cloudflare Pages project | Cloudflare Dashboard |
| Create GCP project + Calendar API | Google Cloud Console |
| Create OAuth **Web** client | GCP → Credentials |
| OAuth consent **Testing** + test users | [docs/google-oauth.md](../../../docs/google-oauth.md) |
| Create GCP service account + JSON key | IAM → Service Accounts |
| Generate VAPID keys | `cd web && npx web-push generate-vapid-keys` |

After bootstrap, **only update GitHub secrets** — CI syncs the rest.

---

## Supabase CLI token (`SUPABASE_ACCESS_TOKEN`)

Supabase is rolling out **scoped** access tokens (project + permission limits). Many accounts still only see **classic** tokens — that is normal today.

### If you see Classic / Scoped tabs

Dashboard → your avatar → **Account** → **Access Tokens**  
([supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens))

1. Open the **Scoped** tab → **Generate new token**
2. **Name:** `family-care-github-dev-ci`
3. **Expiry:** e.g. 90 days
4. **Resource access:** **Selected projects** → your Family Care project only
5. **Permissions — write** for: Database, Auth, Edge Functions, Edge Function secrets
6. Copy the token once → store in GitHub (below)

Direct URL (when rolled out): `https://supabase.com/dashboard/account/tokens/scoped`

### If you only see classic tokens (most common today)

You **cannot** scope a classic PAT per project in the dashboard. Mitigate instead:

| Control | What it does |
|---------|----------------|
| **GitHub Environment `dev`** | Token only available to deploy jobs, not PR CI |
| **Branch deploy rule** | Only `dev` branch can use environment secrets (`task infra:bootstrap:github`) |
| **Dedicated token name** | e.g. `family-care-ci` — easy to revoke if leaked |
| **Rotate** | Revoke and regenerate periodically in Account → Access Tokens |

**Create classic token:**

1. [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) → **Generate new token**
2. Name: `family-care-github-dev-ci`
3. Copy token (shown once)

Classic tokens inherit your **full account** access to all projects you can see — keep it **only** in GitHub Environment `dev`, never in repo-level secrets or local `.env` commits.

### Store in GitHub Environment `dev`

```bash
REPO="GuyErreich/FamilyCareApp"

read -s -p "Supabase access token: " SUPABASE_ACCESS_TOKEN; echo
gh secret set SUPABASE_ACCESS_TOKEN --env dev --body "$SUPABASE_ACCESS_TOKEN" --repo "$REPO"
unset SUPABASE_ACCESS_TOKEN
```

Or: repo → **Settings** → **Environments** → **dev** → **Environment secrets**.

### Still required separately

| Secret | Why |
|--------|-----|
| `SUPABASE_DB_PASSWORD` | Postgres password for `supabase link` / `db push` — not part of the access token |
| `VITE_SUPABASE_URL` / keys | Project API URL and anon key — Project Settings → API |

### Verify

Push to **`dev`** or re-run **Supabase Deploy**. On failure, check the CLI step in the log; scoped tokens fail with missing permission — classic tokens fail with auth or wrong project ref.

---

## Local mirror

Export the same env vars as GitHub secrets, then:

```bash
task infra:sync:dev
```

---

## Branch model

| Branch | CI | Deploy |
|--------|-----|--------|
| `master` | Quality gates | None |
| `dev` | Quality gates | Full control-plane sync |

---

## Re-run deploy

```bash
gh run list --workflow deploy.yml --limit 3 --repo GuyErreich/FamilyCareApp
gh run rerun <run-id> --repo GuyErreich/FamilyCareApp
```
