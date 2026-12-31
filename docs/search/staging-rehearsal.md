# Isolated migration rehearsal · 30 December 2026

**HOLD production migration and deployment.** The local cutover and recovery drill completed. Two billing acceptance checks failed in two consecutive final runs. These are synthetic results, with no inference about actual customer balances or production incidents.

## Reproduce

From the isolated SEO worktree with the project dependencies installed, run:

~~~powershell
npm.cmd run build
node --test tests/*.cjs
node scripts/rehearse-secrets.cjs
~~~

The rehearsal uses the compiled local Worker plus a disposable Miniflare D1 database. It needs no provider login, live credentials or dotenv file. Do not pass real credentials. The ordinary suite passed 11/11. The independent rehearsal intentionally exits 1 on observed release holds, 2 on a handled incomplete run and 0 only if its checks pass. Require an explicit final cleanup line and inspect the complete output. A crash or a partial transcript is inconclusive. The script does not push, deploy, publish or contact a provider.

Baseline was the existing built SEO checkout at e061643. Compared with the last fetched main at 57fbdc2, src/server.ts, src/lib/auth-server.ts, src/lib/functions-server.ts, src/lib/razorpay-sync.ts and d1-schema.sql were unchanged. This does not certify the exact production revision. See [deployment evidence](deployment-evidence.md).

## Isolation

* Per-run generated synthetic keys, identity under example.invalid, local DB constructed from eight schema definitions, no production records or R2, no persistent credential files. No Wrangler account access. The Worker uses loopback with outbound traffic denied. Mail and Razorpay requests in the TypeScript service harness are simulated locally. Neither provider Test mode nor Live mode was used.
* The real compiled Worker processes synthetic subscription webhooks. The signup, login, reset, checkout and synchronization handlers run from their TypeScript sources with test adapters for server functions, environment, database and transport. Secret admission checks and the paused Worker wrapper belong only to the harness. It starts with distinct synthetic keys. It cannot test Cloudflare's actual plain_text to secret_text conversion or edge propagation.
* During preparation, transient local runtime failures left synthetic fixtures. Those were removed. The final script restarts Miniflare between phases instead of reloading it in place. Both final runs disposed their temporary databases and no fixture directories remained.

## Results

| Exercise | Observed outcome |
|---|---|
| Binding admission | Local preflight refused missing or shared keys before startup. This does not prove production code fails closed. |
| Trial registration and sign-in | Mock verification mail, synthetic activation and trial profile succeeded. |
| Signing cutover | Prior session failed verification under the new key. Prior reset token was rejected. Reissued reset and sign-in with the replacement password succeeded. |
| Webhook separation | Former signing key returned 400 with the ledger unchanged. Current key recorded the expected renewal and one commission. Old deliveries need independent reconciliation. |
| Payment API rotation | Mock provider rejected the retired API credential. The fresh credential confirmed the current subscription without another renewal. |
| Recovery | A missing-key candidate was stopped locally. A test-only standby Worker returned 503 on a payment write and 200 on pricing. Restarting the same application with fresh keys retained D1 state and the new session. The held delivery then recorded one additional commission. |
| Checkout | Mock subscription creation and signed four-credit purchase succeeded. The Pro fixture had 24 credits with usage set to three. |
| Duplicate charge | **HOLD.** Redelivery of the already applied renewal changed credits from 24 to 20 and usage from 3 to 0. The referral commission count remained unchanged. |
| Earlier charge | **HOLD.** A previously applied charge for the earlier term moved the stored end date backward by one day, the interval used by the fixture. |
| Cancellation and isolation | Cancellation status updated, unrelated control credits stayed at nine, and no outbound Worker attempts were observed. |

## Before another release attempt

1. Keep the [migration plan](secret-migration-plan.md) on hold. Do not replay pending payment events into a live ledger based on this test. No live purchase, cancellation or reconciliation occurred.
2. Review the renewal path in src/server.ts and applyRazorpayRenewalToD1 in src/lib/razorpay-sync.ts. Commission deduplication alone does not protect the profile and subscription updates. A separately reviewed billing change should make repeated and older events leave the current term, purchased allowance, usage and ledger unchanged. Distinguish a valid new cycle from retries, concurrent deliveries and API reconciliation. Require an atomic accounting decision and regression coverage for each path.
3. Rerun on the exact proposed release and a separately built compatible recovery artifact. Verify provider Test mode and Cloudflare binding-type migration only in an explicitly authorized nonproduction environment. The local pause is a simulation, not a deployed emergency control. Verify authenticated admin access, Google account continuity and Street View safeguards separately before approval.
4. Obtain owner sign-off on outstanding exposure risk, session reset, webhook retry handling, provider window and recovery target. Escalate any suspected credential misuse independently of this release hold.
