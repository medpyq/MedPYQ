# MedPYQ next phase: free preview and combined study

Based on merged PR #6. This branch is a staging candidate; do not assume it is deployed. Existing app routes and IDs stay unchanged; no Flutter source changes.

## Admin setup
- In the admin menu open Demo tests & daily questions. Select exactly one full published paper each for INI-CET, NEET-PG, CMS and FMGE. FMGE must be a complete imported paper. Registered free users can attempt/review that active paper; guests cannot. They can reattempt it. Replacing it replaces the active demo; review of a replaced demo is not available.
- Select an exam and subject, publish an approved 7/30/90-day daily-question schedule. Guest reads are restricted to the current Indian calendar day. Renew before it runs out. No scheduled cloud job or repeated server-side scans. Existing paid-user QOTD still has a fallback.
- Corrections through the original MedPYQ editor update canonical overrides and matching active demo/QOTD copies atomically. Reordering options is matched by option text; ambiguous matches are refused. Existing static test JSON is public on GitHub Pages regardless of Firebase rules; this is not a server-side paywall for those files.

## Combined study
- As a verified Admin or unexpired Plus member, open profile and tap the green profile icon five times in quick succession. Select a subject, PG exams or colleges, units/chapters/batches, progress and search. Gray denotes unseen, yellow means at least two seconds visibly read, green correct, red incorrect. Question IDs are namespaced by source.
- The separate MBBS Profs Prep Firebase project now uses a passwordless dedicated read-only custom-token bridge for verified MedPYQ Admin/Plus. No native Profs subscription or account is assigned. See PROFS_BRIDGE_DEPLOYMENT.md for target rules, IAM setup and the 10-minute read lease. No deployment yet.
- PG question explanations reload canonical corrections on reveal; hyperlinks open the original question/editor and curated MedPYQ concept links use the existing link store. No unverified automatic semantic clusters or cross-project links are generated.
- Selected subject/source fetches are bounded to three concurrent requests with a short in-memory cache; answers lazy-loaded and progress writes bundled. No new always-on backend or mass migration. Static test files remain in place.

## Payment correction and deployment
This branch restores the requested manual-approval workflow: verified captured payment automatically queues a request; no extra student submission, admin alone approves through authenticated backend. See PAYMENT_AND_RULES_DEPLOYMENT.md for rollout, reconciliation, test-mode credentials, billing and webhook steps. Compare actual deployed rules after PR #6 against this candidate before cutover; preserve any safe native Flutter progress keys not yet known to us. Do not publish new rules or deploy checkout independently. Existing live payment behavior is unchanged until coordinated deployment.
 
## Verification
Run `node --test *.test.mjs functions/*.test.cjs`. Run database rules emulator tests as described in the payment guide, then signed-in web and existing Android WebView testing for each role and each exam. Confirm QOTD guest, expired dates, free demo grading and canonical edits, Plus expiry/revocation, profile five-tap and Profs access, payment capture/approval and retry. Actual emulator, live payment and Flutter testing require staging credentials/environment; not executed here.

## Profs payment prerequisite
The provided Profs checkout writes subscriptions directly from browser JavaScript after the gateway callback. The secure automatic-activation replacement uses shared MedPYQ backend functions and the separate Profs PR #1 checkout. Profs remains on Spark; only MedPYQ needs Blaze. See SHARED_FIREBASE_DEPLOYMENT.md before applying target rules. No live changes. MedPYQ manual admin approval remains unchanged.
