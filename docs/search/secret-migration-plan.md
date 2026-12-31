# PanoPublish production secret migration and rotation

**Decision on 30 December 2026 — HOLD.** Planning and read-only verification only. No secret writes, uploads, pushes, deployments, provider changes or database operations are authorized by this document. The owner must approve each production change and its emergency fallback before execution. Use the [provenance record](deployment-evidence.md) for the current baseline. This supersedes earlier snapshots in preview.md.

## What needs protection

* Production reported JWT_SECRET and RAZORPAY_KEY_SECRET as plain_text. Treat the values as exposed because they were tracked. Moving values into encrypted storage does not invalidate prior copies. The active version has no separate RAZORPAY_WEBHOOK_SECRET. Confirm the actual provider setup privately. Do not infer which signing value the provider uses from the absence of that binding.
* The reviewed origin/main source at 57fbdc2 issues 30-day access tokens and five-minute password-reset tokens in src/lib/auth-server.ts. JWT consumers include src/lib/d1-server.ts and src/lib/functions-server.ts. src/server.ts also uses JWT_SECRET as a possible IndexNow authorization credential. Include the indexing job in the cutover. Do not use a public verification file as an administrative credential.
* src/server.ts can fall back to the payment API secret for webhook signing. API callers include src/lib/functions-server.ts and src/lib/razorpay-sync.ts. Check every active runtime, scheduled sync, legacy adapter and payment callback with the service owner. Keep Google OAuth grants, Street View safeguards, D1, R2, plan IDs, subscriptions and credit balances unchanged.
* Current SEO work predates four main commits. Prepare a separate credential-only release from the verified live source. Preserve GA4 configuration, signup attribution, admin work and the panorama revert. Never deploy this SEO checkout wholesale. The existing local binding declarations and checker are useful controls, not a migration.

## 1. Establish the baseline and decision makers

1. Name an owner with stop authority, one release operator, one independent reviewer and a billing reconciliation lead. Reserve a quiet window. Freeze unrelated releases and record the latest UTC version, all traffic shares, binding types, approved source SHA, build digest and fallback version. If the version changes, repeat the checks.
2. Match the active version to a build record as described in deployment-evidence.md. Require evidence of the Street View hotfix and later customer changes. If provenance is unavailable, stop normal rollout. A separately approved, independently reviewed replacement baseline is an alternative to guessing the old SHA.
3. Restrict access to historical source, artifacts and logs. Review provider audit activity for unexpected usage. If misuse is suspected, escalate for emergency revocation and containment. Do not postpone incident response for an SEO release. Do not put secret values, tokens, webhook bodies or private customer data in logs, tickets, command arguments, patches or this repository.
4. Capture aggregate baselines from comparable periods and immediately before the window. Include sign-in and reset success, 401/403 and 5xx rates, payment API authorization failures, checkout completions, webhook signature failures, retry backlog and oldest event, renewal lag, subscription and credit reconciliation discrepancies, and publication errors. Agree on alert thresholds and a responsible observer before starting. No measured baseline means no unattended rollout.

## 2. Prepare the candidate and recovery path outside production

1. Use a separate nonproduction Worker, independent signing material, Razorpay Test mode, synthetic accounts and disposable storage. Disable real mail, publishing, deletion and external customer jobs. Never copy production secrets or D1/R2 data into the preview.
2. Prepare a minimal change to read encrypted runtime bindings and reject missing configuration safely. Remove literal signing defaults, separate IndexNow authorization, and isolate webhook signing from payment API access. A missing webhook key or invalid signature must cause no financial writes. Preserve webhook event deduplication, raw-body verification, subscription identity and credit accounting. Test all consumers before removing any fallback. This is future implementation work.
3. Rehearse the plain_text to secret_text change in staging. Test whether the provider accepts a same-name type change in a single version. If it does not, use fresh, distinct binding names and a reviewed compatibility release. Never delete a live variable first. Check the actual resulting version for stale plaintext entries. Update the checker for temporary aliases before relying on it.
4. Build both the candidate and a minimal known-good recovery build that can read the **new** bindings. Record their full Git SHAs, lockfile, build hashes, version IDs when available and configuration names. Ensure identical database schema compatibility and matching frontend assets. Confirm the recovery build remains usable after old credentials are revoked. A prior production version containing plaintext is not an acceptable default rollback.
5. Run TypeScript, production build and all tests, then exercise login, an existing session, logout, password reset, authorization, admin access, trial signup, checkout, payment verification, renewal, cancellation, duplicate and delayed webhook events, plan limits, credits and read-only tour access. Exercise publishing and deletion protections with mocks only. Rehearse rollback and repeat the tests. The existing public SEO suite alone cannot certify these flows.

## 3. Obtain explicit approval for each production operation

Record the provider, environment, binding names, affected services, window, exact candidate and recovery identifiers, customer impact and authorized rollback actions. Separate approval for provider rotation, Worker secret writes/version creation, source push, traffic deployment and retirement. Do not combine these with SEO deployment. A preparatory upload still requires approval.

[Cloudflare secret commands](https://developers.cloudflare.com/workers/configuration/secrets/) can deploy immediately. Avoid ordinary secret put/delete during preparation. After authorization only, use the [versioned workflow](https://developers.cloudflare.com/workers/wrangler/commands/workers/) to prepare an inactive version, verify the intended base and all bindings after each step, and confirm no traffic shifted. Do not assume multiple version creations accumulate changes. Never use raw secret values in shell history.

## 4. Execute one approved change at a time

Keep a reviewer on the traffic and binding check throughout. If a short storage-only transition is necessary, use the authorized vault source and only a separately approved temporary bridge. Never recover secrets from Git or copy them from logs. Prefer fresh credentials directly when feasible. Minimize any interval during which exposed material remains accepted.

### A. Session signing

1. Separate the indexing job and confirm it works with its own authorization. Have the owner approve user communication and a planned sign-in reset. Protect unsaved work and let active publishes finish. Advise users to request new reset links after cutover.
2. Generate a fresh signing key in the approved secure system. Preflight the new binding on the inactive candidate and recovery build. Choose coordinated cutover across all issuers and validators. Do not split incompatible signing versions across users. Given tracked exposure, do not accept the old key for the full 30-day token lifetime. The recommended cutover invalidates existing sessions. No promise of uninterrupted sessions is possible.
3. After approval, switch traffic, monitor propagation and test with designated accounts. Confirm new sessions survive navigation, old sessions require login, reset links issued after cutover work, old links expire safely, authorization remains correct and indexing still operates. Never revoke customer Google grants as part of session rotation.
4. On failure, stop further changes. Route to the prevalidated recovery code using the fresh key. If the key itself is unusable, issue a fresh replacement under emergency approval. Keep sign-in in controlled maintenance if necessary. Never reinstate the exposed key.

### B. Webhook separation before payment API rotation

1. Have the billing lead verify the live endpoint, provider mode, enabled events, current signing arrangement and pending deliveries. Confirm an independently managed webhook secret. Do not rotate the API secret while webhook verification depends on it.
2. Rehearse old-event retries, duplicate and out-of-order events in Test mode. Verify one financial effect per event and no balance change on invalid events. [Razorpay subscription guidance](https://razorpay.com/docs/webhooks/subscriptions) notes that older deliveries may need the original signing secret.
3. If the prior signing material is independently managed and trusted, use an explicitly time-limited, tested retry path only for eligible prior deliveries. If it was exposed or shared with the API key, do not trust it to authorize new financial writes. Quarantine uncertain events for independent provider verification and reconciliation. Prepare this capability before cutover.
4. Coordinate the dedicated binding and provider endpoint change under explicit approval. Keep the endpoint URL stable. Verify accepted current events and retry handling. Monitor until the actual backlog clears and the [documented retry period](https://razorpay.com/docs/webhooks/) has elapsed. Retire temporary compatibility only with approval.
5. If verification fails, keep the valid dedicated signing arrangement and use the compatible recovery handler. Preserve recoverable delivery records, avoid false success acknowledgments, and reconcile provider events against the ledger before controlled replay. Never disable signature checks or blindly replay financial actions.

### C. Razorpay API key rotation

1. Confirm the correct Live account, active Key ID, replacement timing, whether any overlap is available and handling of checkouts already started. [Razorpay API key guidance](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/) describes a fixed Key ID with replacement of its secret. Confirm the actual dashboard flow before proceeding. Never assume simultaneous validity or an undo button.
2. If replacement invalidates the old secret immediately, obtain approval for a short controlled payment window. Drain in-flight checkouts, pause new checkout creation and dependent sync writes using a tested control, and keep independent verified webhooks available. If no safe pause is possible, stop and prepare one before rotation.
3. After provider and Worker approvals, rotate in the authorized dashboard. Deliver the replacement directly through the approved secure channel to all intended API consumers and the recovery build. Confirm the public Key ID matches. Never ship the private secret to the browser. Check the inactive version, then perform the approved traffic change without splitting incompatible credentials.
4. Verify read-only API access and existing subscription status first. Confirm checkout creation, verification and renewal handling through approved tests. No real charge, refund or subscription modification without specific approval. Resume dependent jobs gradually and reconcile events that arrived during the change.
5. If API calls fail, keep checkout creation paused. Distinguish provider configuration issues from application errors. Restore compatible code with the current valid key or obtain a fresh replacement. Reconcile uncertain requests by provider IDs before any retry. Never duplicate an order, payment, subscription or credit grant.

## 5. Stop conditions and recovery

| Signal | Immediate action | Resume only when |
|---|---|---|
| Unexpected version, split traffic, missing binding or plaintext remaining | Stop promotion and identify the actual active version | Operator and reviewer agree on version, binding types and source |
| New sign-ins fail, authorization changes unexpectedly or publishing regresses | Halt progression and use approved compatible recovery code | Designated account checks and authorization pass |
| Any duplicate financial effect, unexplained credit change, signature failure on a known valid event or API authentication failure | Pause affected financial writes and preserve evidence | Billing lead reconciles each affected event and signs off |
| Error rates exceed agreed baseline thresholds or observability is lost | Stop changes and activate the approved recovery procedure | Metrics and independent checks are healthy |

[Cloudflare rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) sends all traffic to a selected version. It does not reverse external key changes, D1 writes or R2 changes. Confirm the target still exists and its bindings and assets work before using it. If no safe target exists, hold affected operations and recover forward. No blanket database restore, customer asset deletion or disabling of Street View safeguards.

## 6. Close the window

* Recheck at cutover, 5, 15, 30 and 60 minutes, after the webhook retry window and at the next observed renewal. Record aggregate results, outstanding retries and owners. Require explicit sign-off before the next independent rotation.
* Run the local read-only checker and inspect all active versions. Both mandatory bindings must show secret_text. The existing checker permits an absent webhook binding, so separately require the dedicated webhook secret after separation. Confirm zero traffic on legacy versions. Verify old credentials are retired and no plaintext remains in current source or emitted configuration.
* Reconcile provider payments, subscription terms and credit effects. Do not infer success solely from HTTP 200. Record any unresolved exception without sensitive payloads. Schedule historical artifact remediation separately. Do not rewrite shared history without approval.
* Store the evidence tuple in the release record — UTC, approved SHA, source tree, artifact digest, Worker version, traffic shares, binding types, test results, operator, reviewer and recovery version. Keep production on hold if any required evidence is missing.
