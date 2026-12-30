# PanoPublish search review · 30 December 2026

## Decision

Recent Web search traffic weakened. A longer decline is unproven. Prioritize commercial comparison pages and the path to a trial. Preserve the homepage headline while monitoring brand demand. See [intent map and roadmap](opportunities.md), [release checks](release.md) and [render inventory](routes.csv).

## Evidence

Source is the owner’s December 30 Search Console ZIP, Web (text-based), last 12 months selected. Chart.csv actually contains 162 dates from July 20 to December 28. Sum daily counts, divide total clicks by impressions and weight daily rounded position by impressions. Lower position is better.

| Inclusive 2026 window | Clicks | Impressions | CTR | Approx. position |
|---|---:|---:|---:|---:|
| Nov 3–30 |161|10,292|1.56%|9.61|
| Dec 1–28 |144|9,321|1.54%|13.92|
| Sep 29–Dec 28 |468|26,858|1.74%|11.05|
| Jul 20–Oct 8 |228|6,991|3.26%|20.65|
| Oct 9–Dec 28 |402|25,183|1.60%|11.13|
| Full export |630|32,174|1.96%|13.20|

Clicks fell 10.6% and impressions 9.4% in the recent 28 days. Holding November CTR fixed, December impressions predict about 146 clicks. Lower visibility explains most of the arithmetic change. A 4.31-position worsening could reflect changes in the query mix or actual losses. Neither cause is isolated. December 24–28 had 173–230 daily impressions versus 290–399 on December 21–23. Holiday effects are plausible. The two 81-day halves show much stronger later reach, potentially influenced by early site growth. They are a sensitivity check. A full prior three months and last year are absent.

### Full-period segments

| Segment | Clicks | Impressions | CTR | Position |
|---|---:|---:|---:|---:|
| Desktop |413|21848|1.89%|14.21|
| Mobile |210|10129|2.07%|11.15|
| Tablet |7|197|3.55%|7.06|
| India |463|8984|5.15%|10.56|
| US |24|8968|0.27%|15.42|
| UK |7|1329|0.53%|14.00|
| Canada |8|713|1.12%|11.25|
| Brand proxy |125|403|31.02%|1.93|
| Other visible queries |18|8994|0.20%|18.56|

Brand proxy uses case-insensitive pano[ -]?publish including publisher. This can misclassify generic phrases. Only 143 of 630 clicks appear in Queries.csv. Never extrapolate those shares. India leads clicks, US impressions are comparable. Investigate US intent and payment eligibility before promising local terms. No duplicate language editions justify hreflang. Generic city searches like “google maps kochi” (290 impressions, 2 clicks) can dilute qualified metrics. Avoid more city variants.

Pages.csv shows homepage 311 clicks from 1,589 impressions, Panoee 11/2,649, CloudPano 1/874, pricing 3/456, publishing service 15/419 and blog hub 0/700. No time split per URL, query, device or country. The near-zero comparison CTR is a test opportunity. Page and query losses, deindexing, split rankings, image/video trends, competitor gains and conversion changes remain unknown. Historical HTTP API pricing impressions (44) and slashless tutorial impressions (28) warrant checking canonical selection.

## Recovery and monitoring

1. **P0 before release** Confirm the serving Worker revision and current main, retest the hotfix ancestry, check preview responses with the actual edge configuration and address the HTTP 200 variant through an approved HTTPS redirect. Preserve path and query. No broad cache or bot changes.
2. **P1 first week after approved release** Inspect Google-selected canonicals for home, both alternatives, pricing, blog, connection tool and tutorial. Submit the existing sitemap URL once if needed. Watch indexing exclusions and crawl errors. Separate actual HTTP failures from historical URL variants. Check edge logs for verified search and retrieval bots without bypassing WAF.
3. **P1 weekly** Export Web last 28 versus preceding 28 and quarterly versus prior and year ago when available. Use property filters for brand and its inverse. Group by device and country, then filter each target query to Pages to identify competing URLs. Sort by lost clicks and impressions, compare stable-query positions and flag high impressions at positions 4–20. Compare holiday weeks with equivalent historical weeks. Compare Image and Video separately when material. Capture indexed priority URLs from Pages and URL Inspection. Keep the release date and content changes in the log.
4. **P2 monthly** Join aggregate organic landing cohorts to verified GA4 registrations, first published tours and paid subscriptions with a fixed 30-day follow-up. Report rates per organic session and per registration, split by market. Root contains GA4 configuration. No event export or confirmed funnel data was available. Confirm events fire once before using them. Do not include account IDs or billing details. Track mobile and desktop p75 LCP, INP and CLS over rolling 28 days, alongside commercial impressions, nonbrand clicks, target CTR and AI mentions. Set targets after comparable cohorts mature.

## AI and answer visibility

No observed provider results were available on December 30. Ubersuggest returned a reauthentication requirement. Unknown visibility cannot be counted as zero. Monthly, repeat “Which tool connects indoor 360 photos for Google Maps?”, “Panoee alternative for Street View in India?” and “How do I publish Insta360 panoramas?” for ChatGPT, Gemini, Perplexity and Google AI Overviews. Record date, provider, locale, exact prompt, response availability, mention, quoted claim and actual citation URLs separately. Verify pricing claims against the visible plan table.

Production robots included Cloudflare training restrictions alongside app rules explicitly allowing several of the same agents. The app-specific groups also skipped wildcard exclusions for Googlebot, Bingbot and retrieval bots OAI-SearchBot and PerplexityBot. Local changes remove the special overrides. Cloudflare remains responsible for the managed training blocks including GPTBot and ClaudeBot. Inspect the merged file after release. Public fetches cannot establish verified bot access or WAF rules. Robots provides crawl guidance only. Existing llms.txt links core pages and plans. Keep it supplemental and check unsupported savings claims before expanding. No citation or rich-result promise.

The homepage now explains connection order and camera exports. [Google Maps Help](https://support.google.com/maps/answer/7012050?hl=en) describes 2:1 Photo Spheres and a processing window of up to four days for connections. Keep this separate from visibility of individual images. Validate dimensions again when updating camera guides.


## Weekly check

| Week starting | Clicks | Impressions | Position |
|---|---:|---:|---:|
|Nov 3|29|2460|8.12|
|Nov 10|45|2414|9.21|
|Nov 17|36|2050|9.89|
|Nov 24|51|3368|10.82|
|Dec 1|34|3959|15.72|
|Dec 8|42|1921|11.96|
|Dec 15|30|1780|12.62|
|Dec 22|38|1661|13.31|

December 8 is the first comparison to investigate. The week lost 51.5% of the previous week's impressions while clicks rose by eight and position improved. Seasonal demand alone does not explain this pattern with confidence. Compare December 1–7 and 8–14 by page, query and country before changing any city URLs. Check broader terms and transient low-ranking impressions first.
