# Integrated release check · 31 December 2026

**Local integration complete. Production release on hold.** No push, deployment, production configuration change, secret rotation, migration or live payment operation was performed. The production checks used read-only requests.

## HTTPS and lint follow-up

The follow-up supersedes the initial merge results below. Repository lint passed with zero errors and 43 warnings. No rules were disabled. Git enforces LF for JS and TS sources. Formatting was compared with Prettier output from the merge commit. Additional edits addressed escapes, control character validation, image priority typing, Deno declarations and HTTPS routing.

The Worker returns 308 for HTTP on the apex, www and app hosts when routed to it. The target keeps the hostname, path and query. Other hosts including localhost remain available over HTTP. Worker-first routing checks the scheme before static content. GET and HEAD use the ASSETS binding with application fallback on 404. This increases Worker invocations for static traffic. Verify cost, latency and edge host coverage before rollout. Roll back routing code and asset configuration together, keeping secret bindings intact.

TypeScript, build (203/203), serial tests (20/20 including synthetic billing), and 20 offline Edge viewport observations passed. The build could not write a Wrangler diagnostic log outside the sandbox, but completed. Both local Worker modes passed HTTP GET, HEAD and POST redirect checks and HTTPS route checks. The read-only production recheck still returned HTTP 200 and failed all three binding checks. The deployed SHA remains unverified.

## Original merge evidence

The local integration/seo-billing branch starts at fetched origin/main 57fbdc24bf3e8e05d71370d8962134f2b1289baf and merges billing/renewal-idempotency 11515b9662fbe57be3ecb0bed76df3c1228e36ce. The billing branch includes SEO and local binding safeguards. Main contains Street View hotfix f505489aa31b353bbc35b238479adec876f9951d and the panorama revert. Existing worktrees were left intact.

At merge eb6d050, three overlapping files merged without conflicts. Compared with main, signup.tsx adds only its canonical. d1-server.ts preserves the usage returned by a validity-only repair. The parsed Wrangler config is identical after accounting for the two removed plaintext entries and their required binding names. GA4 property configuration is present in the generated server config. No changes were made to main's growth handlers, OAuth implementation, Street View publishing or deletion paths, tour editor, D1 schema, dependency lockfile or dashboard. The merge also formats FAQBlock and moves the FAQ hook ahead of conditional city returns in the shared SEO page.

## Results

| Check | Evidence |
|---|---|
| TypeScript and production build | tsc --noEmit and npm run build passed. 203/203 public routes prerendered |
| Integrated tests | 20/20 passed on the final serial run, zero skipped. Includes admin and growth tests, isolated billing, binding checks, Test adapter unit tests, public HTML and Worker checks |
| Local Worker | Both SSR and assets modes served all 203 routes. Canonicals, missing page, query preservation and discovery files tested |
| SEO | 201 sitemap entries, login intentionally noindex, 993 parsed JSON-LD scripts, no unknown property or type names against the cached Schema.org vocabulary, no aggregate ratings. All 203 routes reachable within three anchor clicks |
| Billing | Compiled Worker with local Miniflare, disposable synthetic D1 data and mock providers. Duplicate preserved 24 credits and 3 used, older charge preserved both dates, concurrent events advanced once, injected failure rolled back. See [billing report](billing-renewal.md) |
| Growth and browser | Local Edge at 375 and 1366 pixels, ten routes at each width. One H1, canonical and robots directive each, no horizontal overflow. City-to-service navigation, blog filtering and trial navigation passed. One signup_click reached the local data layer per click. External requests blocked, no registration submitted or analytics sent |
| Formatting and lint | git diff --check passed. Repository lint failed with 77,398 errors and 43 warnings. 77,382 errors were reported fixable, largely formatting and Windows line endings. Comparing the 20 changed TypeScript files with main after normalizing line endings found no new non-format findings. The existing conditional hook issue was resolved. No bulk formatting or lint suppression applied |

The first parallel suite hit a Windows process termination in the local rehearsal. The residual synthetic fixture was removed. A serial run and a parallel rerun passed, followed by the final serial pass after the hook correction. The browser printed a Windows credential error during shutdown after the observations. No production session or stored credentials were used for browser checks. Local browser measurements do not establish field Core Web Vitals. Earlier SEO inventory and measurements in this directory are historical snapshots.

## Unresolved release gates

1. Read-only deployment check returned hold for Worker 68553490-8b7e-4dcf-b6c6-36f54c2c9f8b at 100% traffic. JWT_SECRET and RAZORPAY_KEY_SECRET remain plaintext. No dedicated RAZORPAY_WEBHOOK_SECRET was reported. Follow the [migration plan](secret-migration-plan.md) under separate approval. Required binding declarations alone cannot migrate them.
2. Exact production Git SHA remains unverified. See [deployment evidence](deployment-evidence.md). Local ancestry establishes only the candidate baseline.
3. Public HTTP root still returned 200. HTTPS home, robots and sitemap returned 200. HTTPS www redirected 301 to apex, slashless pricing redirected 307 and a missing path returned 404. The local fix awaits approved rollout and live verification.
4. Razorpay Test mode was skipped per instruction. Live provider workflows, actual authenticated accounts, cloud binding conversion and external rich-results validation were not exercised. Verify production-equivalent integrations in an approved environment before release.

## Repeat locally

Run from this worktree with dependencies installed. Use serial tests on Windows to reduce concurrent local Worker load.

~~~powershell
npm.cmd run build
tsc --noEmit
node --test --test-concurrency=1 tests/*.cjs
npm.cmd run lint
~~~

The independent read-only check requires authorized Wrangler access and is deliberately outside the offline suite. Run node scripts/check-worker-bindings.cjs separately. No release command is included.
