# Production deployment evidence · 30 December 2026

**Active Worker verified. Exact Git commit unverified.** This record supersedes earlier production snapshots. See the [migration and rollback plan](secret-migration-plan.md). All checks were read-only against production.

## Observed sequence

Cloudflare Wrangler deployment history, UTC on December 30. Version creation and deployment are distinct events.

| Deployment time | Worker version | Observation |
|---|---|---|
|06:14:48|39b4f260-7d02-44d2-9729-10178f3e8666|Prior SEO review snapshot, no longer current|
|07:08:12|3b107e5a-1b67-472d-83cc-121a38fcd5c8|Release later reused in rollback|
|16:08:33|db2dd575-ee56-4c9d-a470-321e3bf68117|Superseded|
|16:12:45|3b107e5a-1b67-472d-83cc-121a38fcd5c8|Rollback message references 57fbdc2|
|16:15:19|68553490-8b7e-4dcf-b6c6-36f54c2c9f8b|Current at verification, 100% of traffic|

The current version was created at 16:15:18.353 UTC by Wrangler. No commit or build identifier appeared in its version or deployment annotations. Repeated reads agreed on the traffic target. Both JWT_SECRET and RAZORPAY_KEY_SECRET were plain_text and no dedicated RAZORPAY_WEBHOOK_SECRET was reported. The local binding check returned 1 as intended.

## Source correlation

* Local Wrangler log wrangler-2026-12-30_16-12-41_484.log records the intent to restore the pre-panorama release per Git rollback 57fbdc2. Cloudflare history independently confirms the target was a previously created version. The message applies only to that rollback. The new deployment 154 seconds later has no matching annotation.
* At review, origin/main was [57fbdc24bf3e8e05d71370d8962134f2b1289baf](https://github.com/panopublish/panopublish/commit/57fbdc24bf3e8e05d71370d8962134f2b1289baf), committed at 16:11:43 UTC. It reverts 27d0fa3. Git ancestry confirmed f505489aa31b353bbc35b238479adec876f9951d in that commit. This does not verify its presence in the running Worker.
* Git reports the same tree 6de9a82c5ea55c15bdc403226845a2281262b64b for 57fbdc2 and 64e82343e433c143e86aa85ae2d8ed10651ab26b. Matching file contents alone cannot establish which commit was checked out, or exclude uncommitted work.
* GitHub returned no push workflow runs or combined status entries for 57fbdc2, 27d0fa3, 64e8234, 89fcf76 or 3ab4209. Checked available local project build logs, Wrangler records and Git reflogs. No record tied 68553490 to a source SHA. The SEO worktree diverges from main at 3ab4209, with four commits unique to each side at review.
* To close the gap, obtain the original 16:15 UTC deployment job or release transcript showing full checkout SHA, clean working tree or documented source inputs, build artifact identity and the returned Worker version ID. A trusted build attestation binding those identifiers is also suitable. Redact credentials. If unavailable, leave this historical identity unknown. For future releases capture source and artifact identifiers and attach a non-sensitive commit annotation at deployment.

## Repeatable checks

Run from the SEO worktree with existing authorized read access. The checker reports binding classifications only. Never share raw Wrangler responses or credentials.

~~~powershell
node scripts/check-worker-bindings.cjs
git rev-parse origin/main
git rev-parse '57fbdc2^{tree}' '64e8234^{tree}'
git merge-base --is-ancestor f505489aa31b353bbc35b238479adec876f9951d origin/main
git rev-list --left-right --count HEAD...origin/main
~~~

A successful ancestry command exits 0. The binding checker reports hold on 1 and incomplete verification on 2. Repeat before any approved change.
