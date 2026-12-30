# PanoPublish growth reports

Open **Admin → Growth & traffic**. The initial overview never requests growth data. Opening the panel pauses the overview query and fetches only the selected report. Date ranges include today. Users retain the existing admin access check.

## Activation funnel

This report reads the existing D1 database. It requires no Google credentials or schema change. It groups retained profiles by creation date in UTC and measures their progress as of the query. Profiles include admin-created accounts. Counts use the earliest retained tour and photo records, plus current or historical publication flags. The mean time to first tour excludes missing and reversed timestamps. Deletions can change the historical cohort. A profile that has published more than one tour counts once. No billing, OAuth or publishing actions run. The client reuses results for one minute.

## Traffic and sources

1. The Worker configuration uses GA4 property 546475896. Confirm that the existing G-LQ2MM2T7DK web stream belongs to this property before comparing results.
2. Enable the Google Analytics Data API in the service account's Google Cloud project. In GA4, select property 546475896 and open **Admin → Property access management → + → Add users**. Grant **Viewer** to `panopublish-analytics@project-41ccd76e-250c-417a-b72.iam.gserviceaccount.com` for this property only. No project-wide administrative role is needed.
3. GA4_PROPERTY_ID is set in wrangler.jsonc. Add the entire service account JSON as the encrypted Worker secret GA4_SERVICE_ACCOUNT_JSON. Keep it out of source control, chat, logs and browser configuration. If service account keys are disallowed, leave Google reporting off pending a keyless integration.
4. Verify the Google tag fires once per intended navigation, including client-side transitions. In a test property check view_pricing on pricing visibility, signup_click on same-origin signup links, and sign_up only after successful email signup. Check the existing site consent settings and property filters before release. No email, name or account ID is included in the new event parameters.
5. Test a campaign link such as /?utm_source=newsletter&utm_medium=email&utm_campaign=launch. Avoid personal information in tags. Compare the same dates and property time zone in GA4. Verify the homepage path is /.

The Worker requests GA4 only when Traffic is opened, using read-only access. Successful responses are cached for 15 minutes per range per Worker isolate. Browser results also have a 15-minute freshness window. No scheduled job is required. Google processing delays, consent, privacy tools, reporting thresholds and missing events can affect results. Viewers see the fetch time. The website funnel uses the optional GA4 funnel API and disappears if unavailable. Per-action visitors are independent counts. Signup conversion uses sessions containing sign_up divided by sessions for that dimension. Source and landing reports show the leading ten rows. A missing conversion row is left unknown when the signup report is limited. Historical signup events cannot be generated retroactively.

## Optional account-level reporting

The aggregate reports work with this feature off. Before enabling, review the consent copy and establish retention and deletion procedures. Apply growth-signup-sources.sql separately in the intended D1 environment after review. Set the Worker binding SIGNUP_ATTRIBUTION to true and the frontend build variable VITE_SIGNUP_ATTRIBUTION to true. Leave both unset to keep collection off. The server flag also disables reading the report. Disabling it does not erase previous records.

A successful opt-in email registration can save a single row for the authenticated new profile. The elapsed time starts at the current document navigation and is capped at 24 hours. Only selected campaign labels, the referring hostname and a restricted landing path are eligible. Redirects, full page reloads and cross-device visits can lose earlier context. Treat these values as unverified marketing hints. The admin report shows only the most recent 100 opt-ins in the period. The table references profiles with cascading deletion. There is no historical backfill.

## Local checks

Run node --test tests/*.cjs, tsc --noEmit and npm run build. The tests use in-memory SQLite and mocked Analytics responses. Live verification requires a configured property and a signed-in admin. Check that opening the overview alone downloads no GrowthReports chunk and sends no growth request.

Google documentation
- [Analytics Data API quickstart](https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart-client-libraries)
- [GA4 funnel reports](https://developers.google.com/analytics/devguides/reporting/data/v1/funnels)
