# documentation

WIP Fumadocs portal that pulls `.mdx` docs straight from repositories across a GitHub organization instead of bundling them locally, using Octokit, `@fumadocs/mdx-remote`, and auto-registered org webhooks.

> [!NOTE]
> Early prototype (Jun–Sep 2025), not production-ready. The remote page fetcher, org file helper, and webhook setup/verification work as standalone reference pieces; event-driven cache revalidation and the remote sidebar tree are not wired up yet.

## What's implemented

- **On-demand remote MDX rendering** ([lib/files/getPage.ts](lib/files/getPage.ts), [app/docs/[[...slug]]/page.tsx](app/docs/%5B%5B...slug%5D%5D/page.tsx)) — fetches `.mdx` files from GitHub via Octokit and compiles them at request time with `@fumadocs/mdx-remote`.
- **Automatic org webhook registration** ([lib/set-webhook.ts](lib/set-webhook.ts), [next.config.mjs](next.config.mjs)) — uses `jiti` to register a GitHub organization webhook (`push`, `repository`) at startup/build, skips duplicates, and deletes stale Vercel preview URL hooks when `PROD_WEBHOOK_PAYLOAD_URL` changes.
- **Webhook signature verification** ([app/api/webhook/route.ts](app/api/webhook/route.ts)) — validates `x-hub-signature-256` payloads using `@octokit/webhooks`.
- **Org-wide GitHub file fetcher** ([lib/files.ts](lib/files.ts)) — `OrganizationFileFetcher` helper for reading files formatted as `<repo>/<path>` across repositories in an org.

## Routing convention

`getPath()` in [lib/files/getPage.ts](lib/files/getPage.ts) maps URLs to GitHub paths inside `GITHUB_ORG_NAME`:

| Route | GitHub source |
| --- | --- |
| `/docs` | `.github/index.mdx` *(in `getPath([])`; `getPage(undefined)` currently returns `undefined`)* |
| `/docs/<page>` | `.github/<page>.mdx` |
| `/docs/<repo>/<path...>` | `<repo>/content/<path...>.mdx` |

## Quick start

Configure environment variables (validated in [env.ts](env.ts)):

```env
WEBHOOK_SECRET=your-secret-min-6-chars
GITHUB_AUTH_TOKEN=ghp_your_token_min_15_chars
GITHUB_ORG_NAME=your-org

# Optional
DEV_WEBHOOK_PAYLOAD_URL=https://your-tunnel.example/api/webhook
PROD_WEBHOOK_PAYLOAD_URL=https://your-domain.example/api/webhook
```

Install and run:

```bash
npm install
npm run dev
```

`next.config.mjs` validates the env and runs `setWebhook()` automatically on startup.

## Current limits

- **Webhook handler is a stub:** [app/api/webhook/route.ts](app/api/webhook/route.ts) verifies the signature and logs the payload, without routing events or triggering revalidation.
- **Remote sidebar tree not wired up:** [lib/custom-loader.ts](lib/custom-loader.ts) returns a hardcoded example page, and [app/docs/layout.tsx](app/docs/layout.tsx) still renders the local `source.pageTree`. `lib/loader/` contains copied `fumadocs-core` source (including a duplicate `page-tree copy/builder.ts`) kept as reference while building the remote loader.
- **Leftover template content:** `content/docs/`, `pageTree.json`, and the landing hero are leftover AutoForm docs from the initial Fumadocs migration.
- **Unused home call:** [app/(home)/page.tsx](app/%28home%29/page.tsx) calls `octokit.rest.orgs.listWebhooks(...)` without using the result.
