# Isolated release review · 30 December 2026

**Local preview passed. Hold production.** This update supersedes the pre-preview status in release.md. Fetched origin/main remained 3ab4209. The SEO worktree included f505489 by ancestry, with no upstream commits missing. The deployed version remains unconfirmed.

## Preview boundary and results

Ran the production build, TypeScript and node --test tests/*.cjs. All eight tests passed, including four existing in-memory tests. tests/worker-preview.cjs loads the compiled ES modules in Miniflare on loopback without production bindings and returns 503 for outbound Worker fetches. It runs after npm run build using the installed Miniflare dependency. The simulated Worker and asset router use the project's compatibility date and nodejs_compat.

* All 203 routes returned 200 with one H1 and the expected canonical in both modes. An unknown page returned 404 in each. Slashless pricing preserved the query during redirection (301 SSR, 307 with assets). The campaign URL canonical was clean.
* The asset router served the exact generated robots.txt, sitemap.xml and llms.txt. Bare SSR alone redirected the file paths, so the client asset directory must accompany the Worker. No WAF or Cloudflare-managed robots simulation.
* Edge browser used the loopback asset preview, blocked external calls and made no form submissions. At 375×812 and 1366×812, home, pricing, both comparison pages, blog, publishing tutorial, FAQ, signup and login each had a single H1, canonical and robots tag with no horizontal document overflow or recorded page exception. Both trial clicks reached /signup/ with a signup input and correct canonical. Both blog searches produced the expected empty state. Windows logged a credential error during browser shutdown after all observations.
* Single local samples across those nine pages gave LCP 88–744 ms at 375px and 88–348 ms at 1366px. TTFB ranged from 9–190 ms and 11–20 ms respectively. No layout shift was recorded in the short observation window. Browser cache was reused, mobile width first, with no network or CPU throttling. These are diagnostic samples only. No field INP or production performance claim.

## Corrections and evidence

| Files | Change | Check |
|---|---|---|
| src/routes/$slug.tsx | Removed hard-coded aggregate ratings and unsupported unlimited offer language. Expressed monthly duration on UnitPriceSpecification | Rendered commercial page JSON-LD parsed |
| src/routes/blog.$slug.tsx | Removed unrelated software offers and ratings on articles. Matched team bylines and structured authors. Omitted default January dates, normalized actual dates and used same-origin image preload | 151 BlogPosting entities, 86 with publication dates, none with modification earlier than publication |
| src/components/AuthorByline.tsx | Link team to site home and display calendar dates consistently in UTC | Tutorial hydrated and dated article markup matched visible time elements |
| src/routes/index.tsx and src/components/TestimonialsGrid.tsx | Disabled self-published LocalBusiness review schema and removed unsupported verification label. Kept testimonial cards | Zero aggregate ratings across 203 routes, previously 166. See [Google review guidance](https://developers.google.com/search/docs/appearance/structured-data/review-snippet) |
| tests/public-seo.cjs and tests/worker-preview.cjs | Regression coverage for ratings, article attribution, dates, canonical URLs, HTTP status and static discovery files | Eight tests passed. Refreshed routes.csv |

Parsed 993 JSON-LD scripts and compared property and type names against the [Schema.org vocabulary](https://schema.org/version/latest/schemaorg-current-https.jsonld). No unknown names. This does not establish valid property ranges, eligibility or live Google rendering.

## Open release gates

1. Wrangler deployment history was unavailable after a failed token refresh. Reauthenticate locally and compare the active deployment to the base. Do not assume Git main is the running Worker. Confirm previously protected workflows in an isolated authenticated environment before release. No live credentials, customer data, payments, OAuth, publishing, deletion or credit operations were tested.
2. Existing tracked Worker settings contain sensitive values. Exclude these from the preview and do not deploy the checked-in settings as-is. Coordinate a separate credential migration and rotation with the owner and verify existing workflows before cutover.
3. Live HTTP root and /pricing/?source=preview both returned 200. An approved edge redirect should cover public HTTP navigation on the canonical host, preserve path and query, and avoid affecting app, API, webhook and callback traffic. Check for loops and verify the first hop. A Worker-only change would miss asset-first responses. No production settings changed.
4. Google PageSpeed API returned 429. Resume with authorized field data when available. External URL tests cannot fetch a loopback preview. Run Google's Rich Results Test and Schema.org Validator on approved preview content. Recheck Cloudflare's merged crawler policy and actual cache responses. Do not publish a preview or send private artifacts to obtain scores.

## P0 follow-up · local configuration only

**Release remains on hold.** The repeat read-only Wrangler deployments list request failed during OAuth refresh with HTTP 400. The live version, traffic split and binding types remain unverified. The latest fetched main is 3ab4209. This is not evidence of the serving version.

On seo/public-search, wrangler.jsonc now declares JWT_SECRET and RAZORPAY_KEY_SECRET by name under secrets.required. Both were removed from vars. All other configuration values and application handlers were left intact. Environment-specific .dev.vars files are ignored. The new tests/worker-bindings.cjs checks both source and generated configuration without printing values. Build and TypeScript passed, 203/203 pages rendered, 10/10 tests passed. No production data or credentials were used in the preview. Local authenticated development requires separate nonproduction bindings. Never rely on application defaults.

This supersedes the earlier plaintext finding only for the current branch tip. Prior revisions, other checkouts and any prior artifacts must still be treated as containing sensitive material. Avoid sharing raw diffs of the removal. No history rewrite or rotation was performed. See [Cloudflare secret configuration](https://developers.cloudflare.com/workers/configuration/secrets/).

Before any production release:

1. Reauthenticate Wrangler locally. Read the current deployment and each active version, traffic share and build metadata. Match deployment evidence to the source commit, including the Street View hotfix. If metadata lacks a commit, use the associated build record. Stop if the mapping is ambiguous.
2. Check the binding names and types without exporting values. A required name does not prove an encrypted binding exists. Do not release with missing, plaintext or unconfirmed bindings.
3. Obtain separate owner approval for migration and rotation. Coordinate signing-key changes with session continuity or planned sign-in, and payment key changes with the matching public key and webhook verification. Test with independent staging credentials and fixtures first. Confirm login, existing sessions, checkout, webhook retries, credits and publishing safeguards. Preserve a tested rollback version compatible with the new bindings. Do not restore exposed credentials.
4. Require separate approval for push and deployment. Recheck served versions and traffic after any approved change.

## Authenticated production verification · 30 December 2026

**HOLD.** This supersedes the earlier failed login and unverified binding status. Wrangler read-only access succeeded. The active deployment remained stable across two history reads surrounding the version and secret metadata checks.

| Evidence | Result |
|---|---|
| Worker | panopublish |
| Active version | 39b4f260-7d02-44d2-9729-10178f3e8666 |
| Traffic | 100% |
| Version created | 2026-12-30 06:14:47.970 UTC via Wrangler |
| JWT_SECRET | plain_text, absent from secret list |
| RAZORPAY_KEY_SECRET | plain_text, absent from secret list |
| RAZORPAY_WEBHOOK_SECRET | No separate binding found |
| Git baseline | Refetched origin/main at 3ab4209d1855a476c50a37f54eca540d9313ded4, includes f505489 by ancestry |

The version and deployment annotations had no commit identifier. No matching local build record established the exact source commit. Time proximity cannot prove production hotfix inclusion. Obtain the release operator's build record tying the version to a commit or a verified artifact. The missing dedicated webhook binding is a coordination item. Confirm the configured provider signing arrangement before changing any payment key. No live webhook requests were made.

Run node scripts/check-worker-bindings.cjs from this worktree with authenticated Wrangler. This standalone read-only check prints only version metadata and allowlisted binding statuses. Exit 1 means binding hold, 2 means unverifiable, 0 verifies binding types only. It does not run automatically during deployment. Live result was 1 as expected. All 11 local tests passed, including simulated missing, mismatched and plaintext bindings. No production values were written to the report or test fixtures.

Do not release the candidate on the assumption that required names convert existing variables into secrets. Owner approval for coordinated migration and rotation is still needed. Keep the earlier staging and rollback requirements. No production configuration, traffic, secrets or application code changed in this review.
