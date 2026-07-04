---
name: deploy-secrets
description: >-
  Rotate or set Cloudflare, Supabase, and GitHub secrets for deploys and smoke
  tests. Use when updating API tokens, VAPID keys, Google OAuth secrets, or
  asking how to put credentials in gh secret set / supabase secrets set.
disable-model-invocation: true
---

# Deploy Secrets (Cloudflare → Supabase → GitHub)

Load [Secrets map](./references/secrets-map.md) for the full cheat sheet.

## When to use

- Rotating Cloudflare Pages API tokens or Supabase credentials
- Deploy smoke tests fail on auth or missing configuration
- User asks how to set GitHub secrets from the shell

## Quick rule: three stores

| Store | Powers |
|---|---|
| **Supabase secrets** | Edge Functions at runtime (VAPID, Google OAuth for calendar refresh) |
| **GitHub repo secrets** | CI: Supabase deploy, build, smoke tests, Cloudflare Pages |
| **`web/.env.local` / `supabase/.env`** | Local dev and smoke tests only (never commit) |

**Never** put service role keys or VAPID private keys in `VITE_*` or GitHub vars (non-secret).

## CI deploy order (push to `dev`)

1. `supabase db push` — migrations
2. `supabase secrets set` — VAPID + Google OAuth
3. `supabase config push` — Auth Google provider
4. `supabase functions deploy`
5. Security smoke tests
6. Cloudflare Pages deploy

Script: `scripts/ci/supabase-deploy.sh` · Workflow: `.github/workflows/supabase-deploy.yml`

## Shell: Supabase

From repo root, project linked via `supabase link`:

```bash
# Web Push (on-shift-change edge function)
npx supabase secrets set VAPID_PUBLIC_KEY="<public-key>"
npx supabase secrets set VAPID_PRIVATE_KEY="<private-key>"
npx supabase secrets set VAPID_SUBJECT="mailto:you@example.com"

# Google OAuth for calendar token refresh (or use task supabase:functions:google-secrets)
npx supabase secrets set GOOGLE_CLIENT_ID="<client-id>"
npx supabase secrets set GOOGLE_CLIENT_SECRET="<client-secret>"
```

After changing edge-function secrets, redeploy:

```bash
task supabase:functions:deploy
```

List names only (values hidden): `npx supabase secrets list`

## Shell: GitHub

From repo root (`gh` authenticated, git remote = this repo):

```bash
# Supabase deploy (CI uses GitHub secrets; local needs same env vars exported)
gh secret set SUPABASE_ACCESS_TOKEN --body "<access-token>"
gh secret set SUPABASE_DB_PASSWORD --body "<db-password>"
gh secret set VAPID_PUBLIC_KEY --body "<public-key>"
gh secret set VAPID_PRIVATE_KEY --body "<private-key>"
gh secret set VAPID_SUBJECT --body "mailto:you@example.com"
gh secret set GOOGLE_CLIENT_ID --body "<client-id>"
gh secret set GOOGLE_CLIENT_SECRET --body "<client-secret>"

# Cloudflare Pages deploy
gh secret set CLOUDFLARE_API_TOKEN --body "<pages-api-token>"
gh secret set CLOUDFLARE_ACCOUNT_ID --body "<account-id>"
gh secret set CLOUDFLARE_PAGES_PROJECT_NAME --body "<pages-project-name>"

# Vite build + smoke tests (Supabase Dashboard → Settings → API)
gh secret set VITE_SUPABASE_URL --body "https://<ref>.supabase.co"
gh secret set VITE_SUPABASE_ANON_KEY --body "<anon-key>"
gh secret set SUPABASE_SERVICE_ROLE_KEY --body "<service-role-key>"
```

Verify names: `gh secret list`

Re-run deploy: Actions → **Deploy to Cloudflare Pages** → Re-run, or:

```bash
gh run rerun --workflow deploy.yml
```

## After rotation checklist

1. Supabase secrets updated + edge functions redeployed (if VAPID or Google OAuth changed)
2. GitHub `VITE_SUPABASE_*` match the hosted project used by smoke tests
3. Edge Functions deployed before first `dev` branch deploy
4. Re-run **Deploy to Cloudflare Pages** workflow

## Common mistakes

- Putting service role or VAPID private keys in `VITE_*` vars (exposed to browser)
- Running deploy before Edge Functions are deployed to hosted Supabase
- Expecting `on-shift-change` smoke to verify push delivery — it only checks HTTP contract (webhook has no HTTP auth today)

## References

- [Secrets map](./references/secrets-map.md) — full table of every secret
- [Supabase hosted setup](../../../docs/supabase-hosted.md)
- [Google OAuth](../../../docs/google-oauth.md)
