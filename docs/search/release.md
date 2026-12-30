# Release evidence · local SEO candidate

Branch seo/public-search in D:/Pano Publish/.seo-work. Fetched origin/main 3ab4209d1855a476c50a37f54eca540d9313ded4 has f505489aa31b353bbc35b238479adec876f9951d as ancestor. The public responses do not identify the production commit. No changes to the existing audit or growth checkouts. No push, deployment, settings, customer access or migrations.

## HTTP and rendering evidence

December 30 read-only public GETs returned 200 for /, /blog/, /pricing/?utm_source=seo-check, /panoee-alternative/, /cloudpano-alternative/, /faq/, /google-street-view-publishing/ and /blog/how-to-publish-360-photos-to-google-street-view/. Each contained an H1 and clean canonical. Campaign parameters were removed. HTTPS www and slashless pricing reached canonical URLs in one redirect. /seo-missing-example/ returned 404. HTTP root returned 200 without redirect. Live robots and the single XML sitemap returned 200, with 203 URLs. No index file needed at this size. Homepage and campaign pricing had CF cache HIT, other sampled HTML MISS, with public max-age=0, must-revalidate. Individual HTTPS root and pricing TTFB samples were 519 and 472 ms. These are spot observations only.

Local builds used existing installed dependencies. npm run build invokes the server fetch handler with empty bindings and produces the prerendered files. Baseline and candidate rendered 203/203 with status 200. This exercises compiled SSR, excluding real Cloudflare bindings, edge rules and personalized sessions. Run tsc --noEmit, npm run build, then node --test tests/*.cjs. Tests use Cheerio present in the lockfile. The inventory uses uncompressed HTML bytes, approximate body words after removing navigation, scripts and styles, minimum anchor depth from home, and CTA presence anywhere on the page. Presence does not establish visibility or persuasion. Review title and copy quality manually before broad rewrites.

## Change register

| Files | Problem and implementation | Expected benefit and local check |
|---|---|---|
| public/robots.txt | Removed agent-specific overrides that bypassed common exclusions and conflicted with managed training controls | Consistent exclusions. Wildcard rules and sitemap declaration tested. Recheck merged edge file |
| generate-sitemap.cjs, public/sitemap.xml | Removed synthetic build timestamps and login/signup discovery entries while keeping prerender | 203 to 201 entries, matching intended routes. No private prefixes |
| src/components/SEO.tsx | Removed redundant positive robots tag and blanket Ahmedabad and alternate-language tags. Normalize breadcrumb URLs | Single robots directive and canonical per page. No invented locale equivalents |
| src/routes/login.tsx, src/routes/signup.tsx | Corrected home canonicals on both public forms and added login noindex via route head | Both self-canonical, only login noindex. Metadata only |
| src/routes/index.tsx | Unified visible FAQs and JSON-LD, corrected processing guidance and offer duration fields, removed duplicate social metadata and extra preconnect. Added guide and pricing links near demo | One social title, FAQ questions in DOM, linked destinations render. Hero trial preserved |
| src/components/FAQBlock.tsx, src/routes/faq.tsx | Scoped schema now opt-in, hub provides its own | Six FAQPage blocks to one. Pricing retains one. Hub HTML 104,586 to 94,492 bytes |
| src/lib/panoee-alternative-data.ts, src/lib/cloudpano-alternative-data.ts | Replaced superlative titles, snippets and generic introductions with decision criteria. Removed missing CloudPano image and dependent image schema | More specific comparison intent. Checked H1, metadata and local image references |
| src/lib/cloudpano-alternative-data.ts, src/lib/cluster3-360-photography-data.ts | Repaired six distinct unresolved internal destinations | All internal page anchors resolve to the local route set |
| src/routes/$slug.tsx | Constrained section grids and allowed long words to wrap | At 375px, Panoee and CloudPano widths went from 442 and 538 to 375 |
| src/routes/blog.index.tsx | Replaced custom array properties with serializable posts and cities, sent only card fields, prioritized featured image, deferred grid images and aligned social title | Recovered hydration and cut blog HTML substantially. No loss of crawlable cards |
| src/routes/pricing.tsx | Removed speculative expiry, unverified fee and misleading unlimited snippet. Added a 45-photo selection example | Plan limits visible and pricing unchanged. Local HTML and structured data checked |
| src/lib/seo-pages-data.ts | Replaced 73 identical source occurrences of an unverified uplift and ranking assertion with a visitor example | 64 rendered pages had the marker before cleanup. Regression checks reject it |
| tests/public-seo.cjs | Added postbuild checks for robots, sitemap, public metadata, internal destinations, local images, JSON-LD parsing and FAQ duplication | Run with the four existing in-memory tests |

## Remaining release gates

* No paid, authenticated or destructive workflows exercised. The diff excludes OAuth handlers, publishing, deletion, credits, billing logic, admin authorization, database, asset storage, deployment configuration and private routes. No private routes in the sitemap. This does not certify production authorization or guarantee absence of private data. Confirm with the existing release suite on an isolated preview.
* Schema checks cover parseability and selected consistency. Validate candidate URLs in [Schema.org Validator](https://validator.schema.org/) and [Google Rich Results Test](https://search.google.com/test/rich-results) once a suitable preview exists. Review existing LocalBusiness, comparison claims, testimonials, older pricing references and remaining repetitive articles against first-party evidence. No new ratings, video dates or unsupported offers were added.
* Public cache policy unchanged. Server handles fingerprinted assets with long immutable caching. Keep private responses out of shared caches. The large SEO data chunk still merits route-level profiling. Check script transfer and execution per route before changing splitting. Inspect font waterfalls and external GA4, Maps and lazy YouTube costs in a representative network. No reliable field CWV, INP, bandwidth or ranking improvement established.
* After approval, verify edge HTTP redirects, canonical and robots responses, signup navigation, public links and mobile rendering. Pause rollout on private output, broken trial links, unexpected noindex or 5xx. Roll back the public release artifact if needed. No database rollback required.

## Final acceptance evidence

TypeScript passed. Production build succeeded. Six tests passed, including both public regression tests. Parsed all inline JSON-LD on the 203 pages. No missing local img sources or visible verification placeholders remained in the checked HTML. Every page had one H1 and was reachable within three links. No pagination on the blog index. Its raw HTML fell from 1,602,951 to 652,483 bytes (59.3%). The SEO data chunk remains 1,967.41 kB (292.19 kB gzip). HTML size is independent of actual compressed transfer or user experience.

Headless Edge loaded the local artifacts with external requests blocked at 375×812 and 1366×812. Home, pricing, both comparisons, blog and FAQ each retained one H1, canonical, description and social title with signup links and no horizontal document overflow. The earlier blog React 418 and duplicate canonical disappeared. Windows printed a credentials error during browser cleanup after all 12 observations. The checks used anonymous local pages only. No authentication, real-device usability or complete interaction test is inferred.
