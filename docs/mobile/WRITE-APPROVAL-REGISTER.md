# Mobile — per-write approval register and template

**Status (2026-11-30): nine writes are approved and open in source** (`APPROVED` in `src/mobile/data/writeGate.js`), each owner-approved with conditions in its `approvals/<operation>.md` (section 6). **The other 44 registered writes are "Not approved" and closed.** Mobile reaches users only through the approved manual release; automatic production deployments build Desktop only. This file is the single place that records, per write, what must be true before it may be opened, and the form an approval takes. It is checked against the registry by `tests/mobileApprovalRegister.test.mjs`, which fails if a write is added to the registry without a row here, or if a row says anything other than "Not approved" while `APPROVED` is empty. **That test keeps the document honest. It is not evidence that any write is safe.**

Read with [STAGING-READINESS.md](STAGING-READINESS.md), [HTTP-408-EVIDENCE.md](HTTP-408-EVIDENCE.md), [AI-STAGING-TEST-PLAN.md](AI-STAGING-TEST-PLAN.md), [NOTIFICATION-PILOT.md](NOTIFICATION-PILOT.md) and [SECURITY-AND-FINANCIAL-GATES.md](SECURITY-AND-FINANCIAL-GATES.md).

## 1. The rules

1. **One write, one approval.** No batches, no "everything in this tier".
2. An approval is **evidence plus a named decision**. Passing automated tests, a clean pilot or a clean 408 run is an input, never the decision.
3. The 408 requirement is recorded either as **satisfied with evidence** (the allowed sentence of HTTP-408-EVIDENCE.md section 6) or as an **owners' written decision to proceed without it, for a stated reason**. It is never recorded as satisfied without evidence.
4. The evidence is for **one backend commit and one database engine**. An approval is void if the commit or engine production runs differs from the one in the record, or if the write's classification changes.
5. Opening a write in production-bound source is a **separate, reviewed commit** adding the name to `APPROVED` and updating the tests that pin it, citing this record. There is no runtime switch, so closing it again means a new build.
6. Exposing Mobile to users also needs the Mobile release approval (`SMARTSPEND_MOBILE_RELEASE_APPROVED`), a different decision that does not imply any write approval.
7. Never mark a write approved on a branch because its tests pass.

## 2. The approval template

Copy this block into `docs/mobile/approvals/<operation>.md` (create the folder when the first approval is written), one file per write. A write with an empty or partly filled file is "Not approved".

```
# Approval: <operation>            (registry: <endpoint>, moves <true|false>, key <...>, dedup <...>)

## Identity
- Operation / endpoint / classification (from writeGate.js at commit <hash>):
- Backend commit evidence was gathered on (and database engine/version):
- Backend commit production runs (confirmed by <name> on <date>):  [must equal the line above]
- Frontend commit tested (pilot branch):
- Tier (register) and its baseline requirements met:  yes / no

## Backend evidence (source)
- Files and lines read (routes, request, action/service, resource), on both refs where they differ:
- What a duplicate request does (replay / refused / second effect):
- What an unknown outcome leaves behind and how it is recovered:
- Errors the endpoint can return and which are certain refusals:

## Staging evidence
- Staging isolation verified (STAGING-READINESS.md 3.1), record id:
- Cases run (ids from the plan), with pass / fail / not run + reason, evidence folder:
- Same request repeated: result.   Same key + different data: result.   Ownership: result.   Authorisation / consent: result.
- Unknown outcome (response lost, timeout) on a real browser: result and server state.
- Server's figures used by the screen (not computed locally): confirmed how.
- Money isolation (if applicable): ledger/balance counts before and after.
- Provider cost (if applicable): usage log and provider dashboard.

## HTTP 408
- Evidence record id and the allowed sentence:   OR   owners' written decision to proceed without it and why:

## Mobile behaviour
- Closed gate sends zero requests (build without the operation): evidence.
- One tap sends one request: evidence.   Double tap: evidence.
- Key lifecycle (same key after unknown outcome / new key after certain refusal / nothing stored but key and hash): evidence.
- Both languages and directions; light and dark; devices and browsers tested (versions, protocol used):

## Risk statement (plain language)
- What can still go wrong if this write is opened, who is affected, how we would notice, and how we would stop (rebuild and redeploy; time rehearsed):

## Decision
- [ ] Approved   [ ] Approved with conditions (list)   [ ] Rejected
- Approver (name, role, date):            Reviewer, not the tester (name, date):
- Tester (name):
- The exact change that will open it (commit message / diff summary):
- Re-review required when: the backend commit changes; the classification changes; the browser or hosting changes; the write's payload changes; <others>.
- What this approval does NOT cover:
```

## 3. The register

### Tier 1: not money, harmless to repeat (`same-result`)

**Baseline before approval:** Per-write staging evidence, the 408 evidence (or the owners' recorded decision), a pilot run of the same shape as NOTIFICATION-PILOT.md, a signed approval.

| Operation | Request | Moves money | Key | Server dedup | Status | Notes |
|---|---|---|---|---|---|---|
| `ai.messageFeedback` | `POST /ai/messages/{id}/feedback` | false | none | `same-result` | **Not approved** |  |
| `ai.insightFeedback` | `POST /ai/insights/{id}/feedback` | false | none | `same-result` | **Not approved** |  |
| `ai.insightDismiss` | `POST /ai/insights/{id}/dismiss` | false | none | `same-result` | **Not approved** |  |
| `ai.settings` | `PUT /ai/settings` | false | none | `same-result` | **Not approved** |  |
| `account.update` | `PATCH /accounts/{id}` | false | none | `same-result` | **Not approved** |  |
| `budget.update` | `PATCH /budgets/{id}` | false | none | `same-result` | **Not approved** |  |
| `goal.update` | `PATCH /savings-goals/{id}` | false | none | `same-result` | **Not approved** |  |
| `recurring.update` | `PATCH /recurring-transactions/{id}` | false | none | `same-result` | **Not approved** |  |
| `debt.update` | `PATCH /debts/{id}` | false | none | `same-result` | **Not approved** |  |
| `profile.update` | `PUT /profile` | false | none | `same-result` | **Not approved** | Email change needs the verification flow checked on staging |
| `notifications.markRead` | `PATCH /notifications/{id}/read` | false | none | `same-result` | **Not approved** | First pilot: NOTIFICATION-PILOT.md section 3 |
| `notifications.markAllRead` | `POST /notifications/read-all` | false | none | `same-result` | **Not approved** | Second pilot, only after markRead is signed: NOTIFICATION-PILOT.md section 4 |
| `notifications.preferences` | `PATCH /notifications/preferences` | false | none | `same-result` | **Not approved** | Explicit true/false, never a toggle; one preference only |

### Tier 2: not money, but a repeat has an effect or the write is destructive

**Baseline before approval:** Everything in tier 1, plus an explicit, written decision by the owners about what a duplicate or a lost answer costs, because the server cannot replay it.

| Operation | Request | Moves money | Key | Server dedup | Status | Notes |
|---|---|---|---|---|---|---|
| `category.create` | `POST /categories` | false | none | `unique-index` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/category.create.md](approvals/category.create.md)); open in source. |
| `category.update` | `PATCH /categories/{id}` | false | none | `unique-index` | **Not approved** | Registry keeps unique-index although a copy sets the same values; changing it is a reviewed change |
| `category.archive` | `POST /categories/{id}/archive` | false | none | `once-only` | **Not approved** | No restore exists; the name stays taken |
| `ai.conversationCreate` | `POST /ai/conversations` | false | none | `duplicates` | **Not approved** | No dedup: a copy is another empty conversation |
| `ai.conversationDelete` | `DELETE /ai/conversations/{id}` | false | none | `once-only` | **Not approved** | A copy is a 404 |
| `ai.dataDelete` | `DELETE /ai/data` | false | none | `same-result` | **Not approved** | Destructive; restore the snapshot afterwards; explicit acknowledgement in the UI |
| `account.create` | `POST /accounts` | false | none | `unique-index` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/account.create.md](approvals/account.create.md)); open in source. |
| `account.archive` | `POST /accounts/{id}/archive` | false | none | `once-only` | **Not approved** | No restore exists; refused for a savings plan's funding account |
| `budget.create` | `POST /budgets` | false | none | `unique-index` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/budget.create.md](approvals/budget.create.md)); open in source. |
| `goal.plannedContribution` | `POST /savings-goals/{id}/planned-contributions` | false | none | `duplicates` | **Not approved** | A copy creates a second planned contribution |
| `installment.postpone` | `POST /savings-goals/{id}/planned-contributions/{iid}/postpone` | false | client | `once-only` | **Not approved** | Smart Savings (flag-gated; sent from `data/writePlanApi.js` only). Names the plan and lock versions it was reviewed against, checked under row locks; an applied postpone bumps `lock_version`, so a copy is a coded 409 version conflict. On develop a 500 or an uncoded 409 can answer a postpone that happened: an unknown outcome, never resent. Needs the owners' decision on that lost-answer case, plus staging evidence |
| `installment.skip` | `POST /savings-goals/{id}/planned-contributions/{iid}/skip` | false | client | `once-only` | **Not approved** | Smart Savings (flag-gated; `data/writePlanApi.js` only). Postpone's shape and checks: the reviewed plan and lock versions, under row locks; an applied skip leaves the installment no longer open, so a copy is a coded 409. Can't be undone. On develop a 500 or an uncoded 409 can answer a skip that happened: an unknown outcome, never resent. Needs the owners' decision on that lost-answer case, plus staging evidence |
| `profile.password` | `PATCH /profile/password` | false | none | `unverified` | **Not approved** | Classification unverified: a copy after success fails on the current password |
| `export.create` | `POST /report-exports` | false | none | `duplicates` | **Not approved** | A copy queues another export |
| `auth.forgotPassword` | `POST /auth/forgot-password` | false | none | `same-result` | **Not approved** | Public. A copy sends no second email inside the broker's 60 s throttle and later replaces the earlier link. AUTH-RECOVERY.md |
| `auth.resetPassword` | `POST /auth/reset-password` | false | none | `once-only` | **Not approved** | Public. Single-use token: a copy after success is 422, so a lost answer cannot be told from a bad link. A success ends every session. AUTH-RECOVERY.md |
| `email.resend` | `POST /auth/email/verification-notification` | false | none | `same-result` | **Not approved** | Signed in, 6/min per user. A copy sends one more email. AUTH-RECOVERY.md |

### Tier 3: spends provider quota or uploads for AI

**Baseline before approval:** Everything in tier 1, plus the provider strategy of AI-STAGING-TEST-PLAN.md section 2, a spend cap, and the lowered limits; cost recorded.

| Operation | Request | Moves money | Key | Server dedup | Status | Notes |
|---|---|---|---|---|---|---|
| `receipt.upload` | `POST /ai/expense-captures` | false | client | `key-atomic` | **Not approved** | Uploads a file for AI reading; provider cost |
| `voice.upload` | `POST /ai/voice-expense-captures` | false | client | `key-atomic` | **Not approved** | Uploads audio for AI reading; provider cost; microphone behaviour needs real devices |
| `ai.message` | `POST /ai/conversations/{id}/messages` | false | client | `same-result` | **Not approved** | Spends provider quota; needs the failure and slow cases of AI-STAGING-TEST-PLAN.md (option B); open last in AI |
| `ai.insightsRefresh` | `POST /ai/insights/refresh` | false | none | `same-result` | **Not approved** | Spends provider quota through the job; shares the generation throttle with messages |

### Tier 4: money, completed atomically with its key on `develop`, and one-time reversals

**Baseline before approval:** Everything in tier 1, plus the staging run of the money cases (replay of the same key and request, the same key with other data, insufficient balance, ownership), balances compared with the ledger, on the commit production runs, and the financial gates of SECURITY-AND-FINANCIAL-GATES.md.

| Operation | Request | Moves money | Key | Server dedup | Status | Notes |
|---|---|---|---|---|---|---|
| `transaction.expense` | `POST /transactions/expense` | true | client | `key-atomic` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/transaction.expense.md](approvals/transaction.expense.md)); open in source. |
| `transaction.income` | `POST /transactions/income` | true | client | `key-atomic` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/transaction.income.md](approvals/transaction.income.md)); open in source. |
| `goal.create` | `POST /savings-goals` | false | client | `key-atomic` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/goal.create.md](approvals/goal.create.md)); open in source. |
| `transaction.reverse` | `POST /transactions/{id}/reverse` | true | none | `once-only` | **Not approved** | Money. A lost answer cannot be told from 'already reversed' |
| `transfer.create` | `POST /transfers` | true | client | `key-atomic` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/transfer.create.md](approvals/transfer.create.md)); open in source. |
| `transfer.reverse` | `POST /transfers/{id}/reverse` | true | none | `once-only` | **Not approved** | Money. As above |
| `goal.contribution` | `POST /savings-goals/{id}/contributions` | true | client | `key-atomic` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/goal.contribution.md](approvals/goal.contribution.md)); open in source. |
| `goal.withdrawal` | `POST /savings-goals/{id}/withdrawals` | true | client | `key-atomic` | **Approved** | Owner-approved with conditions 2026-11-30 ([approvals/goal.withdrawal.md](approvals/goal.withdrawal.md)); open in source. |
| `debt.paymentReverse` | `POST /debt-payments/{id}/reverse` | true | none | `once-only` | **Not approved** | Money. As above |
| `receipt.confirm` | `POST /ai/expense-captures/{id}/confirm` | true | client | `key-atomic` | **Not approved** | Money. Posts an expense from a reviewed receipt |
| `voice.confirm` | `POST /ai/voice-expense-captures/{id}/confirm` | true | client | `key-atomic` | **Not approved** | Money. Posts an expense from a reviewed recording |
| `whatsapp.confirm` | `POST /integrations/whatsapp/expense-drafts/{id}/confirm` | true | client | `key-atomic` | **Not approved** | Money. Needs the WhatsApp consent wording and Meta sandbox |

### Tier 5: money or keyed creates, blocked on the unmerged backend fix

**Baseline before approval:** Everything in tier 4, plus the backend fix (`fix/financial-idempotency-p0` or equivalent) merged, **deployed**, and confirmed on the commit production runs, then re-verified on staging on that commit.

| Operation | Request | Moves money | Key | Server dedup | Status | Notes |
|---|---|---|---|---|---|---|
| `transaction.correct` | `PATCH /transactions/{id}` | true | client | `key-fix-pending` | **Not approved** | Money. As above, plus the request hash omits date, description and reference on develop |
| `debt.payment` | `POST /debts/{id}/payments` | true | client | `key-fix-pending` | **Not approved** | Money. As above |
| `recurring.create` | `POST /recurring-transactions` | false | client | `key-fix-pending` | **Not approved** | Key required only on the fix branch |
| `debt.create` | `POST /debts` | false | client | `key-fix-pending` | **Not approved** | Key required only on the fix branch |
| `installment.confirm` | `POST /savings-goals/{id}/planned-contributions/{iid}/confirm` | true | client | `key-fix-pending` | **Not approved** | Money (Smart Savings, flag-gated; `data/writePlanApi.js` only). One account only; sends the confirmation preview's versions, its `suggested_amount` exactly and the chosen account. `ConfirmSavingsInstallmentAction` completes the key outside the money's transaction on develop (BE-01). The versions make a copy of an applied confirmation a coded 409, but a lost answer is an unknown outcome. Blocked until the P0 fix is merged, deployed and confirmed; multi-account confirmation has no Mobile send path |

### Tier 6: never approvable as classified

**Baseline before approval:** None. The classification must first change in a reviewed commit, after the backend takes the occurrence in the request.

| Operation | Request | Moves money | Key | Server dedup | Status | Notes |
|---|---|---|---|---|---|---|
| `recurring.confirmNext` | `POST /recurring-transactions/{id}/confirm-next` | true | derived | `next-open` | **Not approved** | NEVER APPROVABLE as classified: a copy posts the following occurrence. The recurring safety work is out of scope here |
| `recurring.skipNext` | `POST /recurring-transactions/{id}/skip-next` | false | none | `next-open` | **Not approved** | NEVER APPROVABLE as classified: a copy skips the following occurrence |

## 4. Recommended order (what to evidence next)

1. Build staging and verify isolation. 2. Mobile reads against staging. 3. The 408 evidence. 4. `notifications.markRead`, then `notifications.markAllRead` (NOTIFICATION-PILOT.md). 5. The rest of tier 1, one at a time. 6. Tier 2 after the owners decide each risk. 7. Tier 3 (AI) in the order of AI-STAGING-TEST-PLAN.md section 7, `ai.message` last. 8. Tier 4 and then tier 5 only after the backend fix is merged, deployed and confirmed. 9. Tier 6 never, until the backend and the classification change.

The order is a recommendation for gathering evidence. It does not approve anything and may be changed by the owners, in writing.

## 5. Keeping the register in step

- A new registered write needs a row here in the same commit (the test enforces it).
- A change to a write's classification in `writeGate.js` needs the row, its tier and its notes updated in the same commit, and voids any approval for it.
- When the first write is approved, the "Not approved" cell of that row changes to "Approved, see approvals/<operation>.md" **in the same commit that adds it to `APPROVED`**, and the guard test is updated in that commit by a person who has read this file's rules.

## 6. Owner decisions recorded

### 2026-11-27: conditional approval of the first-release evidence

The project owner stated, on 2026-11-27: **"موافق على الاعتماد المشروط"** ("I approve the conditional approval"). Recorded here as a **conditional** decision, for **this release only**:

- **Accepted:** isolated local evidence (backend code identical to production `a82197f`, local MySQL 8.4.13, fictional data) **in place of hosted staging** for the nine writes listed in [approvals/local-evidence-exception.md](approvals/local-evidence-exception.md) section 4. This is the owners' written decision allowed by rule 3 for HTTP 408 and replaces the staging requirement of tiers 1 to 4 for these writes only.
- **Accepted risks, with their existing mitigations:** HTTP 408 / Chrome's automatic resend (not reproduced; keyed writes are replayed by the backend, unkeyed tier 2 creates are refused by their unique rule and the page says the record may be the person's own), and tier 2 lost answers for `account.create`, `budget.create`, `category.create` (no duplicate possible; honest wording and a fresh list, `d1943e4`).
- **Conditions (all must hold):**
1. The production MySQL version is confirmed and recorded in [approvals/local-evidence-exception.md](approvals/local-evidence-exception.md) section 1 (BE-05).
2. The production backend runs `a82197f` with the P0 code unchanged; any change to it voids this decision for the affected writes.
3. The installed PWA is tested on real iOS (Safari / WebKit) and Android (Chrome) devices before the public release.
4. Each of the nine writes is signed by an approver and an independent reviewer (not the tester) in its `approvals/<operation>.md`.
5. Ledger and balances are monitored for the first week after activation.
- **Not decided here, still PENDING:** each write's signature (approver and reviewer) and the activation itself. Every row in section 3 stays "Not approved" and `APPROVED` stays `Object.freeze([])` until a write's file is signed; opening a write is then the separate reviewed commit of rule 5.
- **Out of scope:** `account.update`, `budget.update` and every untested write stay excluded.

### 2026-11-30: owner-only review (independent reviewer waived), and condition status

The project owner explicitly approved, on 2026-11-30, **waiving the independent reviewer** of rule 2 and of condition 4 above, for **this release only** and for the nine writes of [approvals/local-evidence-exception.md](approvals/local-evidence-exception.md) section 4 only.

- **What changes:** each of the nine writes needs the **owner's own signature** in its `approvals/<operation>.md`; the "Reviewer, not the tester" line reads "Waived (owner decision 2026-11-30)". Condition 4 is replaced by: "Each of the nine writes is signed by the owner."
- **What does not change:** every write's decision stays **PENDING** until the owner signs that write's file; every row in section 3 stays "Not approved"; `APPROVED` stays `Object.freeze([])`; opening a write is still the separate reviewed commit of rule 5. The waiver does not extend to any later release or any other write.
- **Risks of an owner-only review (accepted by this decision):**
  - No second person checks the evidence: a mistake in a record, a misread test result or a wrong classification can go unnoticed, because the person deciding is also the person who reads the evidence.
  - The tester's and the approver's view can coincide (the same assumptions behind the tests and the decision).
  - Less protection against pressure to release: nobody outside the decision can stop it.
  - Mitigations kept: one write, one signature (rule 1); every write still closed in source until a separate commit; the automated register check (`tests/mobileApprovalRegister.test.mjs`); first-week ledger vs balance monitoring (condition 5); rollback by rebuilding with the write closed or Mobile off.

**Condition status (2026-11-30):**

| # | Condition | Status |
|---|---|---|
| 1 | Production database confirmed (BE-05) | **Recorded:** production runs **MariaDB 11.8.9**; backend compatibility suite on it **268 / 268 PASS** (owner-reported, 2026-11-30). See the open point below. |
| 2 | Production backend `a82197f`, P0 code unchanged | Confirmed by the owner (2026-11-30) |
| 3 | Installed PWA on real devices | **Android (Chrome): installation PASS** (owner, 2026-11-30, after `bd8134e`); the other Android checks and **every iPhone check are outstanding** ([PWA-AND-DEVICE-QA.md](PWA-AND-DEVICE-QA.md)) |
| 4 | Signatures | Owner-only (above); all nine **PENDING** |
| 5 | First-week ledger / balance monitoring | After activation |
| — | Hosting: `index.html` and the worker served with `Cache-Control: no-cache` on Hostinger | **Outstanding.** Production serves `index.html` with no `Cache-Control` (checked 2026-11-30); see [RELEASE-AND-ROLLBACK.md](RELEASE-AND-ROLLBACK.md) "Hosting the release must have" |

**Open point (rule 4):** the write evidence was gathered on **MySQL 8.4.13**; production runs **MariaDB 11.8.9**. Rule 4 makes an approval void when the engine differs. The 268 / 268 compatibility run is the evidence that bridges the two engines; the owner must state, in each write's signature, that it is accepted for that write.

### 2026-11-30 (later): iPhone testing postponed; Android device result

- **iPhone waiver:** the project owner explicitly approved **postponing real iPhone (Safari / WebKit) PWA testing until after launch** and **accepts the residual iOS compatibility risk** for this release only. Condition 3 of 2026-11-27 is therefore met by Android alone for this release. The risk accepted: installation, standalone launch, safe areas, sign-in, offline page and the update prompt are unverified on iOS, so iPhone users may meet a defect the release did not catch; it would be noticed through user reports and fixed by a new build (no write behaviour is iOS-specific; every write stays server-checked).
- **Android (Chrome, real device), owner-reported PASS:** installation, standalone launch, sign-in, navigation, offline page ([PWA-AND-DEVICE-QA.md](PWA-AND-DEVICE-QA.md)).
- **Unchanged:** the HTTP 408 and tier 2 decisions of 2026-11-27; the owner-only review above; MariaDB 11.8.9 with 268 / 268 PASS (condition 1). Each of the nine `approvals/<operation>.md` files now has an **Owner sign-off** checklist, all unticked; every decision stays **PENDING** and `APPROVED` stays `Object.freeze([])` until the owner signs. `account.update`, `budget.update` and every untested write stay excluded.

| # | Condition | Status |
|---|---|---|
| 1 | Production database | Recorded: MariaDB 11.8.9, 268 / 268 PASS; rule 4 engine difference to be accepted per write in the sign-off |
| 2 | Backend `a82197f`, P0 unchanged | Confirmed 2026-11-30; re-confirmed in each sign-off |
| 3 | Real devices | Android PASS (owner-reported); iPhone **postponed by owner waiver** |
| 4 | Signatures | Owner only; all nine **PENDING** |
| 5 | First-week ledger / balance monitoring | After activation |
| — | Hosting no-cache | `public/.htaccess` (`3c7fc39`, `61a6393`); verify with `curl -I` after the first deploy that contains it |

### 2026-11-30 (final): owner decisions for the nine first-release writes

The project's sole owner explicitly approved each of the nine writes below, one by one, on 2026-11-30. The decisions were given in ChatGPT and relayed by the owner to the Claude Code session that recorded them; no signed copy is held in the repository. Each is recorded in its own file as **APPROVED WITH CONDITIONS, NOT ACTIVATED**, referencing the accepted local evidence, MariaDB 11.8.9 (268 / 268), the HTTP 408 and tier 2 decisions of 2026-11-27 and the iPhone waiver. The owner-only review (independent reviewer waived) is unchanged.

| Write | Tier | Owner decision | Activated |
|---|---|---|---|
| `transaction.expense` | 4 | Approved with conditions | yes (in source) |
| `transaction.income` | 4 | Approved with conditions | yes (in source) |
| `transfer.create` | 4 | Approved with conditions | yes (in source) |
| `goal.create` | 4 | Approved with conditions | yes (in source) |
| `goal.contribution` | 4 | Approved with conditions | yes (in source) |
| `goal.withdrawal` | 4 | Approved with conditions | yes (in source) |
| `account.create` | 2 | Approved with conditions | yes (in source) |
| `budget.create` | 2 | Approved with conditions | yes (in source) |
| `category.create` | 2 | Approved with conditions | yes (in source) |

- **Excluded:** the other 44 registered writes, `account.update` and `budget.update` included. Their rows and the rows above stay "Not approved" in section 3 until the activation commit.
- **Production condition status:**

| Condition | Status |
|---|---|
| Backend `a82197f` with the P0 code unchanged, from deployment evidence | **PENDING.** Owner-reported. Not verifiable from this workstation on 2026-11-30: the backend repository cannot be fetched (SSH key unreadable), the GitHub Actions runs need credentials, and the API exposes no revision. Supporting only: the last fetched `origin/develop` tip is `a82197f` and the backend deploy workflow publishes `develop`; `/up` answers 200. Verify from the deploy run log or the server's checked-out revision. |
| Production database MariaDB 11.8.9, compatibility 268 / 268 | Owner-reported; accepted in each decision |
| Hosting: `Cache-Control: no-cache` on `/`, `/m/`, `/smartspend-mobile-sw.js` | **PENDING** until the first deploy with `public/.htaccess` and a `curl -I` check |
| Android installed PWA | Owner-reported PASS (installation, standalone, sign-in, navigation, offline) |
| iPhone | Postponed by owner waiver; residual risk accepted |
| First-week ledger / balance monitoring | After activation |

- **Activation (not done):** one reviewed commit per write, or one commit naming each write, that adds it to `APPROVED`, changes its row to the approved status and updates the guard tests (rule 5), made only after the two PENDING conditions above are closed.

### 2026-11-30 (activation): the nine writes opened in source

- **Backend condition:** the owner confirmed through GitHub Actions that the latest successful backend production deployment is `a82197f` (2026-11-30). Recorded as **owner-confirmed deployment evidence**; the recording session could not open the run itself (no GitHub credentials on that workstation). Consistent with the last fetched `origin/develop` tip (`a82197f`), which the backend deploy workflow publishes.
- **Activation:** `APPROVED` lists exactly the nine writes of the table above; their section 3 rows read **Approved**. `tests/helpers/launchWrites.mjs` holds the same list, and the gate, register and bundle tests pin the shipped line to it. The other 44 writes stay closed, including `account.update` and `budget.update`.
- **Still open before users can reach them:** the hosting check (`Cache-Control: no-cache` on `/`, `/m/`, `/smartspend-mobile-sw.js`) is **PENDING**. It can only run after the first deploy that contains `public/.htaccess` (a Desktop-only deploy), and it must pass **before** the manual Mobile release run. First-week ledger / balance monitoring starts with that run.
- **No effect without the release:** every automatic production deployment pins `VITE_MOBILE_ENABLED` off, so a merge ships Desktop only, with no Mobile code and so no write, until the manual run with `mobile_release` and the recorded approval variables.
