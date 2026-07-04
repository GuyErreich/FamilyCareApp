# Secrets map — Cloudflare, Supabase, GitHub

One-page reference for Family Care Scheduler. Values are examples; replace with yours.

## Architecture

```
Push to dev branch
    → Supabase deploy (migrations, secrets, auth config, Edge Functions)
    → Security smoke tests (live Edge Functions)
    → Cloudflare Pages deploy (web/dist)

PR / push to master or dev
    → Quality gates only (lint, test, audit, Gitleaks, CodeQL)
```

---

## 1. Cloudflare — Pages deploy

**Dashboard:** My Profile → **API Tokens** → Create token with **Cloudflare Pages** permissions

| Copy | Goes to |
|---|---|
| Token value | GitHub `CLOUDFLARE_API_TOKEN` |
| Account ID | GitHub `CLOUDFLARE_ACCOUNT_ID` |
| Pages project name | GitHub `CLOUDFLARE_PAGES_PROJECT_NAME` |

---

## 2. Supabase — CI deploy (`scripts/ci/supabase-deploy.sh`)

On push to **`dev`**, GitHub Actions runs (in order):

1. `supabase db push` — apply `supabase/migrations/`
2. `supabase secrets set` — VAPID + Google OAuth for Edge Functions
3. `supabase config push` — sync Google Auth provider from `config.toml`
4. `supabase functions deploy` — `on-shift-change`, `refresh-google-calendar-token`

**Required GitHub secrets for Supabase deploy:**

| Secret | Source |
|--------|--------|
| `SUPABASE_ACCESS_TOKEN` | [Dashboard → Account → Access Tokens](https://supabase.com/dashboard/account/tokens) |
| `SUPABASE_DB_PASSWORD` | Database password from project create |
| `SUPABASE_PROJECT_REF` | Project ref (optional if `VITE_SUPABASE_URL` is set — derived automatically) |
| `VAPID_PUBLIC_KEY` | Web Push public key (same value as `VITE_VAPID_PUBLIC_KEY` in web app) |
| `VAPID_PRIVATE_KEY` | Web Push private key — **never** in `VITE_*` |
| `VAPID_SUBJECT` | e.g. `mailto:you@example.com` |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth Web client ID |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth Web client secret |

Local equivalent (export env vars, then):

```bash
task supabase:deploy
```

Manual one-offs (without full CI script):

```bash
task supabase:push
task supabase:functions:google-secrets   # reads supabase/.env
task supabase:functions:deploy
task supabase:auth:google
```

**List secret names on hosted project:** `supabase secrets list`

---

## 3. GitHub — `gh secret set`

Repository secrets (Settings → Secrets and variables → Actions). From repo root:

```bash
REPO="GuyErreich/FamilyCareApp"

# Supabase deploy (dev branch push)
gh secret set SUPABASE_ACCESS_TOKEN   --body "<access-token>"     --repo "$REPO"
gh secret set SUPABASE_DB_PASSWORD    --body "<db-password>"      --repo "$REPO"
gh secret set SUPABASE_PROJECT_REF    --body "<project-ref>"      --repo "$REPO"
gh secret set VAPID_PUBLIC_KEY        --body "<vapid-public>"     --repo "$REPO"
gh secret set VAPID_PRIVATE_KEY       --body "<vapid-private>"    --repo "$REPO"
gh secret set VAPID_SUBJECT           --body "mailto:you@example.com" --repo "$REPO"
gh secret set GOOGLE_CLIENT_ID        --body "<google-client-id>" --repo "$REPO"
gh secret set GOOGLE_CLIENT_SECRET    --body "<google-secret>"    --repo "$REPO"

# Cloudflare Pages deploy + cleanup
gh secret set CLOUDFLARE_API_TOKEN          --body "<pages-api-token>" --repo "$REPO"
gh secret set CLOUDFLARE_ACCOUNT_ID         --body "<account-id>"       --repo "$REPO"
gh secret set CLOUDFLARE_PAGES_PROJECT_NAME --body "<pages-project>"    --repo "$REPO"

# Vite build + smoke tests (Supabase Dashboard → Settings → API)
gh secret set VITE_SUPABASE_URL       --body "https://<ref>.supabase.co" --repo "$REPO"
gh secret set VITE_SUPABASE_ANON_KEY  --body "<anon-key>"                --repo "$REPO"
gh secret set SUPABASE_SERVICE_ROLE_KEY --body "<service-role-key>"      --repo "$REPO"
```

**Avoid shell history for sensitive values:**

```bash
read -s -p "Secret: " VAL; echo
gh secret set SUPABASE_SERVICE_ROLE_KEY --body "$VAL"
unset VAL
```

**List names:** `gh secret list --repo "$REPO"`

**Re-run deploy:**

```bash
gh run list --workflow deploy.yml --limit 3
gh run rerun <run-id>
```

---

## 4. Local only — `web/.env.local` / `supabase/.env`

**Never commit.**

| File | Used for |
|------|----------|
| `web/.env.local` | Vite dev, smoke tests |
| `supabase/.env` | Local `task supabase:auth:google`, `task supabase:functions:google-secrets` |

```env
# web/.env.local
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_VAPID_PUBLIC_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

---

## 5. Sync checklist (avoid deploy gate failures)

| Must be ready | Why |
|---|---|
| All Supabase + Cloudflare secrets set in GitHub | `deploy.yml` validates before each stage |
| GitHub Environment **`dev`** created | Supabase deploy + Pages deploy target it |
| **`dev`** branch exists and is pushed | Deploy triggers on push to `dev` only |
| `master` stays quality-gates-only | No auto-deploy to production |

---

## 6. Branch model

| Branch | CI | Deploy |
|--------|-----|--------|
| `master` | lint, test, audit, Gitleaks, CodeQL | none |
| `dev` | same quality gates | Supabase → smoke tests → Cloudflare Pages |

Create `dev` once:

```bash
git checkout -b dev
git push -u origin dev
```

---

## 7. Quick smoke test (local)

```bash
task web:security:google-calendar-token
task web:security:on-shift-change
```
