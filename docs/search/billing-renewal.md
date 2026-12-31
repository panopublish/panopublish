# Renewal correction and synthetic staging results

Branch billing/renewal-idempotency, based on the isolated rehearsal commit 6b8e7ad. This report supersedes the two failed local checks in [the original rehearsal](staging-rehearsal.md). No production changes or schema migrations were performed.

## Decision

Both original failures are fixed in the local candidate. Keep production on hold. Test on an authorized nonproduction provider account and confirm the actual deployed source and D1 schema before rollout. The original branch includes earlier SEO and local configuration changes, so review the billing commit separately before integration with current main.

| Synthetic case | Before | Fixed candidate |
|---|---|---|
| Repeat of an applied charge after four credits purchased | 24 credits and 3 tours used became 20 and 0 | 24 and 3 retained. Plan, status, commission count, profile validity and subscription end unchanged |
| Previously applied earlier charge | End moved back one day | Full account snapshot unchanged |
| Same-end activation or another payment reference for that end | Risk of repeated reset | No extra reset or commission |
| Three concurrent deliveries of a new term | Unprotected independent writes | One extension and one new commission. 24 credits, usage reset once |
| Failure at final commission insert | Earlier writes could remain | Local D1 rolled back all statements. Retry succeeded and retained two unspent extra credits after 22 of 24 tours used |
| Expired profile with current paid subscription | Reconciliation could reset usage | Matching provider term restored profile validity alone and retained two tours used |
| Older subscription superseded by a new subscription | Risk of overwriting replacement | Old event did not update either term or reset the profile |

## Behavior and assumptions

* src/lib/razorpay-sync.ts uses the latest recurring subscription and a strictly advancing provider period end as the renewal identity. It compares instants against both stored validity dates within the write. Credit purchase records do not select the recurring subscription. The expiry repair path only restores a matching current term and leaves counters alone.
* The [D1 batch transaction](https://developers.cloudflare.com/d1/worker-api/d1-database/) updates the subscription, profile and eligible commission together. SQLite changes() gates the subsequent statements. A statement failure rolls back all of them. This requires the existing referral tables and columns in the target database. A schema mismatch must stop rollout. No new tables or indexes are needed.
* At a genuine cycle change, the old plan quota is consumed before extra credits. The new quota receives the positive difference between the prior allowance and the larger of prior quota or usage. For Pro with 24 credits and three used, four extras remain. With 22 used, two remain. The existing profile stores a combined allowance, so this treats above-base manual grants the same as purchased extras. Confirm this interpretation before release. No change to one-time order creation or purchase settlement.
* src/server.ts rejects a missing or invalid provider current_end with HTTP 422 instead of fabricating a date from delivery time. src/lib/functions-server.ts applies the same term guard to its alternative charge handler. Reconciliation uses current_end instead of inferring coverage from a future charge date. Review provider fixtures for missing fields before rollout. src/lib/d1-server.ts preserves the returned usage after an expiry-only repair.
* These checks cover matching and older term deliveries. They do not provide a permanent event ledger or establish how a provider correction with a later end for the same payment should be classified. No live account history was inspected or repaired.

## Verification

TypeScript passed. Production build and prerender completed for 203/203 routes. The standalone synthetic rehearsal passed and the complete suite passed 12/12 with the expanded rehearsal included. The Worker used Miniflare and temporary D1 data. Payment provider and mail calls were simulated. The rehearsal also exercised signed webhook key separation, mock API cutover, checkout, cancellation, a standby pause, recovery and cleanup. No production secrets, remote D1, R2 or live billing calls were used.

From the worktree after installing project dependencies:

~~~powershell
npm run build
node --test tests/*.cjs
node scripts/rehearse-secrets.cjs
~~~

The last command is optional for detailed rehearsal output. tests/billing-renewal.cjs already runs it as part of the suite. The release still requires the [separate production safeguards](secret-migration-plan.md) and owner approval.
