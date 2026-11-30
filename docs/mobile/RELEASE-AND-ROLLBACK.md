# Mobile — release and rollback

## Current state

- `VITE_MOBILE_ENABLED` is off unless it is exactly `"true"`.
- A production build with it on also needs the release approval in the build environment (`scripts/mobileBuildFlag.mjs`). An invalid value means off.
- A flag-off build contains no Mobile module (`scripts/mobileEntryPlugin.mjs`; `tests/mobileBundle.test.mjs`, `tests/mobileFlagOff.test.mjs`).
- Every Mobile write is closed in source (`data/writeGate.js`), whatever the flag.
- **Branch:** `integration/mobile` is backed up on `origin` (at `c7c4319` when this was written, 2026-11-13). It is **not merged** into `development` (which is an ancestor of the branch; the branch is 55 commits ahead) and **nothing from it is deployed**. Only a push to `development` deploys.
- Branch guards that live only on this unmerged branch do not protect production today.
- **Production workflow (`deploy-hostinger.yml`):** pins `VITE_MOBILE_ENABLED` off at job level and fails if it is not; pins Smart Savings **on** with its approval (released 2026-10-24, `docs/savings-goals/smart-plans.md`). It runs lint and a build, no tests. A push to `development` always builds Desktop only. Mobile can only be shipped by a **manual run** (`workflow_dispatch`, from `development`) — see "Approved Mobile release" below. Nothing on this branch is in `development` yet, so none of it applies to production until it is merged.
- **CI (`ci.yml`):** lint and `npm test` on pull requests and on `integration/**` pushes. No secrets, no deployment. It was added after the last full local run on Windows and **has not yet run on GitHub's Linux runner**; treat its first result as the first Linux evidence for the suite. It is deliberately not a step of the deploy workflow, so a test failure cannot block an unrelated production release.
- **Last local verification (Windows, Node, 2026-11-14, on top of `b1996e2`):** `npm test` 1,968 / 1,968 (342 suites), `npm run lint` clean. The suite includes the flag-off, flag-on and PWA bundle builds (`mobileBundle.test.mjs`). A flag-off production-mode build has no Mobile chunk; a production-mode build that asks for the PWA warns and emits no worker; `APPROVED` is still `Object.freeze([])`.
- **PWA readiness (local and staging only, never production):** the worker covers `/m` and `/m/` (script `/smartspend-mobile-sw.js`, scope `/m`), with 192/512/maskable/Apple icons, theme colour and `viewport-fit`. In headless Chrome: installability errors none, offline reload of `/m` and `/m/` shows the offline page, update waits for the Reload tap, rollback with the retire worker leaves nothing behind (30 of 30 checks; `PWA-AND-DEVICE-QA.md`). Real devices, the real host and screen readers remain unverified.

## Write-safety readiness (Phase 2G, documents only)

No write is approved and none is open (`APPROVED = Object.freeze([])`, 53 registered writes). Opening one needs per-write evidence and a named approval, not passing tests. The package:

| Document | What it is |
|---|---|
| [STAGING-READINESS.md](STAGING-READINESS.md) | What exists, what is missing, the staging checklist, how a pilot build is isolated, the recommended order |
| [HTTP-408-EVIDENCE.md](HTTP-408-EVIDENCE.md) | The unproven 408 rule: the risk stated precisely, the staging-only experiments, pass and fail, the record. **Not satisfied** |
| [AI-STAGING-TEST-PLAN.md](AI-STAGING-TEST-PLAN.md) | The test matrix for the nine AI writes and the provider decision |
| [NOTIFICATION-PILOT.md](NOTIFICATION-PILOT.md) | The first pilot (`notifications.markRead`, then `notifications.markAllRead`): acceptance criteria and stop conditions |
| [WRITE-APPROVAL-REGISTER.md](WRITE-APPROVAL-REGISTER.md) | One row per registered write (tiers, blockers, all "Not approved") and the per-write approval template; kept in step with `writeGate.js` by `tests/mobileApprovalRegister.test.mjs` |

## Known release blockers

Mobile is **not ready for production**. Open items, by who can close them. None of them is a Frontend code defect, and none was changed by this documentation phase.

**Backend (outside this repository; not verified here):**
1. **Atomic idempotency completion (P0): deployed.** The fix (`fix/financial-idempotency-p0`, merged as backend PR #6) runs in production at backend `a82197f` (2026-11-27), together with the named-occurrence recurring change (`f60bc09`). Expense, income and goal create are reclassified `key-atomic` from that source; the other writes the fix touched (correction, debt payment, debt and recurring create, Smart Savings confirm) keep `key-fix-pending` until their own source re-check. None is open: each still needs staging evidence and a signed approval.
2. The other backend items in `WRITE-INTEGRATION.md` "Remaining backend API blockers" (creates with no duplicate protection, `skip-next`, password change, reversal 409 codes, import batches).

**Environment and validation (no staging or device evidence exists):**
3. **No staging environment.** Every Mobile read was run only against a local Laravel on fictional data. Nothing, including category writes, was run against staging. The plan to build one, and the evidence each write needs before it can be opened, is in [STAGING-READINESS.md](STAGING-READINESS.md); the unproven HTTP 408 rule has its own plan in [HTTP-408-EVIDENCE.md](HTTP-408-EVIDENCE.md).
4. **No real-device testing:** no iOS or Android, no installed-PWA run, no camera or microphone capture, no screen reader (VoiceOver, TalkBack). Browser checks used headless Chrome.
5. **Google sign-in is untested for real.** It is covered only by mocks; the Google client ID must allow the origin that serves `/m/signin`.

**Product and approvals:**
6. No release approval (`SMARTSPEND_MOBILE_RELEASE_APPROVED`), no per-write opening approval, Decision B (`funding-preview`) and the WhatsApp consent wording are pending.

**Known frontend limits (not blockers, tracked for a later phase):**
- The PWA has never been built for production, so no user can install Mobile yet; the approved path now exists ("Approved Mobile release" above).
- Offline, a screen that was never opened or prefetched shows the "download failed" state with a Reload button; only the prefetched screens (Activity, Planning, More, Accounts, a transaction) work offline.
- A HEIC/HEIF receipt is refused in the picker (it is never uploaded), because the backend accepts only jpeg, png and webp. A HEIC photo renamed to `.jpg` is not detected on the device; the backend's file guard still refuses it.
- Mobile now sends `workspace_id` to `/financial-alerts`: `FinancialAlertController` (`fix/financial-idempotency-p0 @ 6b696d72`) reads `workspace_id`, and `id_workspace` appears nowhere in the backend. The full version's dashboard alerts card (`FinancialAlerts.jsx`) had the same mismatch and now sends `workspace_id` too (regression test `tests/financialAlerts.test.mjs`); it no longer returns the alerts of every workspace the user manages.
- The PWA icons (192, 512, maskable 512, Apple touch 180), the theme colour and `viewport-fit` exist in PWA builds only, which are never built for production. No CSP or Permissions-Policy is defined in the repository.

## Approved Mobile release (workflow inputs)

The production workflow decides Mobile in its "Resolve Mobile release" step, fail-closed, and hands the result only to the build step (step `env` takes precedence over the job's pinned `"false"`). Inputs default to off.

| Input | Also needs (repository variable, exactly `true`) | Build gets |
|---|---|---|
| none (a push, or a manual run with the defaults) | — | Mobile off, no PWA, no worker |
| `mobile_release` | `SMARTSPEND_MOBILE_RELEASE_APPROVED` | `VITE_MOBILE_ENABLED=true` + the Mobile approval |
| `mobile_pwa` (with `mobile_release`) | `SMARTSPEND_MOBILE_PWA_RELEASE_APPROVED` as well | the PWA: worker, manifest, icons |
| `mobile_pwa_retire` (not with `mobile_pwa`) | — | the retire worker only (rollback) |

- An input without its variable **fails the run**; it never deploys Desktop alone in its place. A near-miss value (`TRUE`, `1`, `true `) is no approval. `tests/mobileBuildFlag.test.mjs` runs the step's script with bash for every case.
- After the build, "Validate build" checks that the PWA files exist exactly when the PWA was resolved, and that a Desktop-only build has no `dist/m` and no worker.
- The variables are the recorded approval: set them only after the decision in WRITE-APPROVAL-REGISTER.md rule 6, and unset them after the release. They approve the presentation only; every Mobile write stays closed (`APPROVED = Object.freeze([])`).
- Rollback: run again with no Mobile input (Mobile off) and, if the PWA had shipped, with `mobile_pwa_retire`; keep the retire worker deployed until visitors have returned.

### Hosting the release must have (outside this repository)

The repository ships one host file, `public/.htaccess` (since 2026-11-30), copied into every build so each release carries it: SPA fallback for every non-file path (directories included, so `/m/` reaches the app although a PWA build has a `dist/m/` folder), `Cache-Control: no-cache` on `index.html`, `smartspend-mobile-sw.js`, `sw.js` (retire) and `manifest.webmanifest`, and the JavaScript and `application/manifest+json` MIME types. Pinned by `tests/hostingRules.test.mjs`. Before it was added, production served `index.html` with no `Cache-Control` (checked 2026-11-30).

**Hostinger action before the first deploy that contains it:** the production `deploy.sh` lives only on the host (`/home/u316277277/deploy/smartspend-web/deploy.sh`). Check that it publishes the release's own `.htaccess` (and does not overwrite it with a host copy); merge into `public/.htaccess` any rule a host `.htaccess` has today (HTTPS redirect, security headers), since the shipped file then replaces it. After each deploy purge the Hostinger CDN cache and check with `curl -I` that `/`, `/m/` and `/smartspend-mobile-sw.js` return `Cache-Control: no-cache`. (The staging workflow writes its own `dist/.htaccess` over this one; its `.js` immutable rule would also pin the worker, to fix before staging runs a PWA build.)

Before the first Mobile run, confirm on the host:
- `/m`, `/m/` and every `/m/*` path serve `index.html` (SPA fallback), but `/m/manifest.webmanifest` and `/m/*.png` are served as files;
- `/smartspend-mobile-sw.js` served as `text/javascript` with `Cache-Control: no-cache`; `index.html` `no-cache`; `/assets/*` immutable; the manifest as `application/manifest+json`;
- HTTPS on the web origin (a worker needs it); CORS on the API allows that origin; security headers unchanged;
- the Google client ID allows the origin serving `/m/signin`.

## Before a controlled rollout

1. Answer the backend questions in BACKEND-CONTRACT-GAPS.md, and run the Mobile reads against staging with fictional data.
2. Run a real-browser screenshot and regression pass on the final build:
   - Mobile at 320–430 px, in English and Arabic, light and dark, at 1.25×, 1.5× and 2× text;
   - Desktop flag-off against the baseline, and flag-on with Desktop selected.
3. Verify cross-tab sign-in and sign-out in two real browser tabs on both presentations (the shared AuthProvider change).
4. Check on real iOS and Android devices.
5. Check hosting:
   - the SPA fallback serves `index.html` for `/m/*`;
   - cache-control is `no-cache` for `index.html` and immutable for `/assets/*`;
   - CORS allows the web origin;
   - security headers are unchanged.
6. Get a release approval recorded in the build environment, on staging first.

## Rollback

- **Mobile:** rebuild with `VITE_MOBILE_ENABLED` unset. Every `/m/*` URL then reaches the app's NotFound through the catch-all route, and canonical `/dashboard/*` URLs are untouched. Deep links to `/m/*` do not break the app.
- **The PWA has never been built for production.** A production-mode build makes it only for an approved release (`scripts/mobilePwa.mjs`; workflow input `mobile_pwa`). To roll a production PWA back, run the workflow with `mobile_pwa_retire`.
  - If a staging origin ever ran the PWA build, the next non-PWA build removes the `/m/` worker and its caches on the first Mobile page load. This was tested in Chrome; see PWA-AND-DEVICE-QA.md.
  - On such an origin, `/smartspend-mobile-sw.js` (and `/m/sw.js` from the first builds) must then not be served as a real file from an old deploy.
  - **Flag-off rollback (resolved for staging):** a flag-off build has no Mobile code, so it cannot remove that worker itself. Build it with `SMARTSPEND_MOBILE_PWA_RETIRE=true` (build shell only; refused in production mode). That adds one static file, `m/sw.js`, a retire worker that deletes the `sm-pwa-*` caches and unregisters itself, and changes nothing else in the output. Verified in Chrome on the final source: the worker and its cache were gone on the first Mobile visit after the switch, and a control run without the option kept them (PWA-AND-DEVICE-QA.md). Serve it as JavaScript with `no-cache`, and keep it deployed until visitors have returned. Not yet verified on a real staging host or a device.
- **Mobile sign-in** (`9586419`) is Mobile-only: reverting it sends signed-out Mobile visitors to the full version's sign-in again, as before. The AuthProvider is not changed by it.
- **Google sign-in on Mobile** (`39db937`) imports two of the full version's plain-JS modules (`useGoogleSignIn.js`, `googleIdentity.js`); nothing in them changed. Reverting it restores the link to the full version's sign-in page. Before release, the Google client ID must allow the origin that serves `/m/signin` (handoff §6).
- **The test-loader fix** (`tests/helpers/loader.mjs`, `7205aad`) touches tests only.
- **The cross-tab auth change** is two commits (`9fe88c7`, `355ee62`) and can be reverted on its own. Reverting it brings back the cross-tab identity mismatch described in SECURITY-AND-FINANCIAL-GATES.md §4.
