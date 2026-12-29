# documentation

Fumadocs portal prototype that pulls `.mdx` docs from repositories across a GitHub organization instead of bundling them locally, using Octokit, `@fumadocs/mdx-remote`, and auto-registered org webhooks.

## Implemented

- **Remote MDX rendering** ([lib/files/getPage.ts](lib/files/getPage.ts), [app/docs/[[...slug]]/page.tsx](app/docs/%5B%5B...slug%5D%5D/page.tsx)) — fetches `.mdx` files via Octokit and compiles them on demand with `@fumadocs/mdx-remote`.
- **Auto-registered org webhooks** ([lib/set-webhook.ts](lib/set-webhook.ts), [next.config.mjs](next.config.mjs)) — registers a GitHub org webhook (`push`, `repository`) at startup via `jiti`, dedupes existing hooks, and cleans up stale Vercel preview URL hooks.
- **Signature verification** ([app/api/webhook/route.ts](app/api/webhook/route.ts)) — validates `x-hub-signature-256` headers with `@octokit/webhooks`.
- **Org file fetcher** ([lib/files.ts](lib/files.ts)) — `OrganizationFileFetcher` helper for reading `<repo>/<path>` files across org repos.

## Routing

`getPath()` in [lib/files/getPage.ts](lib/files/getPage.ts) maps routes inside `GITHUB_ORG_NAME`:

| Route | GitHub source |
| --- | --- |
| `/docs` | `.github/index.mdx` |
| `/docs/<page>` | `.github/<page>.mdx` |
| `/docs/<repo>/<path...>` | `<repo>/content/<path...>.mdx` |

## Quick start

Set env vars (validated in [env.ts](env.ts)):

```env
WEBHOOK_SECRET=your-secret-min-6-chars
GITHUB_AUTH_TOKEN=ghp_your_token_min_15_chars
GITHUB_ORG_NAME=your-org

# Optional
DEV_WEBHOOK_PAYLOAD_URL=https://your-tunnel.example/api/webhook
PROD_WEBHOOK_PAYLOAD_URL=https://your-domain.example/api/webhook
```

```bash
npm install
npm run dev
```

## Remaining

- Wire webhook events to cache revalidation ([app/api/webhook/route.ts](app/api/webhook/route.ts) only logs verified payloads).
- Replace local `source.pageTree` and leftover AutoForm docs with a remote org tree ([lib/custom-loader.ts](lib/custom-loader.ts) is a stub; `lib/loader/` holds copied `fumadocs-core` reference code).
