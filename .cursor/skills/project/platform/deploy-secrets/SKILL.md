---
name: deploy-secrets
description: >-
  Rotate or set GitHub Environment dev secrets for the control-plane deploy.
  Use when updating API tokens, VAPID keys, Google OAuth, GCP service account,
  or asking how to put credentials in gh secret set.
disable-model-invocation: true
---

# Deploy Secrets — GitHub Control Plane

Load [Secrets map](./references/secrets-map.md) for the full cheat sheet.

## Model

**GitHub Environment `dev`** holds deploy secrets. **Repository** secrets hold only `VITE_SUPABASE_*` for PR builds.

On push to **`dev`**, CI configures:

1. **Supabase** — migrations, auth URLs, edge secrets, functions
2. **GCP** — OAuth Web client JS origins + redirect URIs
3. **Cloudflare** — Pages env vars + deploy

Local dev uses `web/.env.local` and `supabase/.env` only — never commit.

## Bootstrap

```bash
task infra:bootstrap:github   # Environment dev + dev-branch deploy rule
task infra:print-secrets      # gh secret set template
# then gh secret set ... --env dev
```

## CI scripts

| Script | Purpose |
|--------|---------|
| `scripts/ci/supabase-deploy.sh` | Supabase full deploy |
| `scripts/ci/gcp-oauth-sync.sh` | GCP OAuth URI merge |
| `scripts/ci/cloudflare-pages-sync.sh` | Cloudflare Pages env vars |
| `scripts/ci/print-gh-secret-commands.sh` | Print `gh secret set` template |
| `scripts/ci/bootstrap-gh-dev-environment.sh` | Create `dev` env + branch deploy rule via `gh api` |

Local mirror: `task infra:sync:dev` (export env vars first).

## Never in VITE_* or public vars

- `SUPABASE_SERVICE_ROLE_KEY`
- `VAPID_PRIVATE_KEY`
- `GOOGLE_CLIENT_SECRET`
- `GCP_SERVICE_ACCOUNT_JSON`

## References

- [Secrets map](./references/secrets-map.md)
- [Supabase hosted setup](../../../docs/supabase-hosted.md)
- [Google OAuth](../../../docs/google-oauth.md)
