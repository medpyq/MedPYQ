# Single Blaze project: MedPYQ + Profs Prep

Owner approved upgrading only MedPYQ. This is a candidate, not deployed. Production backend is entirely in `medpyq-elearning` (Blaze); Profs `mbbs-profs-prep48c` retains Spark, native Authentication, RTDB and existing hosting. No new paid Profs functions or duplicated content.

## Three roles, distinct trust
- MedPYQ payment functions create verified requests and require admin approval.
- `profsPaymentApi` and `profsPaymentWebhook` run in MedPYQ under a dedicated runtime account. API verifies native Profs JWT against the configured Profs project (not MedPYQ) and checks order ownership. It uses separate Razorpay credentials and activates verified Profs purchases automatically. The target Profs DB keeps receipts, subscriptions and order ledger. Profs site calls the MedPYQ endpoint with its native ID token; no additional login. No MedPYQ membership is created.
- `openProfsBridge` uses another dedicated runtime and a Profs token signer to issue read-only, time-limited study identity after checking the MedPYQ invitation. No payment or subscription rights. The browser never receives private keys.

## Firebase setup — only one billing account
1. Back up both projects' actual deployed rules and relevant data. Confirm MedPYQ Blaze upgrade and set a budget alert appropriate to owner (e.g. ₹100 alert threshold as a suggestion only; not a guaranteed cap). Keep Profs Spark. Verify actual Cloud Console budget and no-cost allowances; a spend cap can pause payments and needs owner approval. No minimum warm instances, bounded maximum instances, no polling jobs, no bulk content copies.
2. In MedPYQ Cloud IAM create two service accounts, e.g. `profs-payments@medpyq-elearning.iam.gserviceaccount.com` and `profs-bridge@medpyq-elearning.iam.gserviceaccount.com`. No downloadable key. Payment runtime gets Firebase Realtime Database Admin on the Profs project only, not MedPYQ DB or Auth Admin. This underlying IAM role is privileged: the Admin SDK additionally uses `databaseAuthVariableOverride` with exact server-only `medpyq_bridge_payment_service` UID and claim. Profs rules permit only individual user payment transaction and payment-record paths; no root user listing, banks, settings, or admin-private access via the overridden client. Never grant project Owner/Editor. Protect the runtime because a compromised IAM identity could bypass these rules. Enable required IAM/Realtime Database APIs as needed. The MedPYQ deployer needs ability to attach these runtime accounts. Give each runtime access only to its required secrets. Native Profs tokens verify cryptographically without using Auth Admin.
3. Bridge runtime reads MedPYQ RTDB via Firebase Realtime Database Viewer and has Service Account Token Creator only on a dedicated Profs signer account (no Profs project-wide token-creator grant; no other IAM role needed on signer). Configure as described in PROFS_BRIDGE_DEPLOYMENT.md.
4. Deploy parameters in MedPYQ:
   - PROFS_PAYMENTS_RUNTIME = payment runtime account email
   - PROFS_BRIDGE_RUNTIME = bridge runtime account email
   - PROFS_BRIDGE_SIGNER = dedicated signer account email in Profs
   - PROFS_TARGET_PROJECT_ID = mbbs-profs-prep48c
   - PROFS_TARGET_DATABASE_URL = https://mbbs-profs-prep48c-default-rtdb.firebaseio.com
   - PROFS_ALLOWED_ORIGIN = https://mbbsprofsprep.github.io
   - Set all six Razorpay secrets (Med three and Profs three) in MedPYQ Secret Manager. Do not replace an existing live secret with a test key on a live function. Separate test configs or local emulators; never paste actual secrets in chat/GitHub.
   ```sh
   firebase functions:secrets:set PROFS_RAZORPAY_KEY_ID --project medpyq-elearning
   firebase functions:secrets:set PROFS_RAZORPAY_KEY_SECRET --project medpyq-elearning
   firebase functions:secrets:set PROFS_RAZORPAY_WEBHOOK_SECRET --project medpyq-elearning
   ```
5. Run local tests and both rules emulators before any production deploy. Use fake target project and credentials in emulator; if a deployed staging function is needed, owner must explicitly approve its cost and configure a separate Spark Profs target and different origin/secret names. Do not accidentally point a staging backend at production. Shared backend target and allowed origin configurable; the production Profs checkout URL points to MedPYQ us-central1. For test checkout override URL only in isolated copy. Verify native login, all roles, admin emails verified, successful/failed/cancelled/duplicate/callback-closed/refund test cases, source isolation and Flutter.
6. With tests passed, reconcile existing payments and establish maintenance window. Deploy named functions in MedPYQ only; never deploy functions against Profs. Configure Profs Razorpay `payment.captured` webhook to `https://us-central1-medpyq-elearning.cloudfunctions.net/profsPaymentWebhook` with matching secret, and MedPYQ merchant webhook separately. Confirm each correct account. Profs PR #1 has database-only firebase.json and revised checkout. Apply target Profs rules and coordinated Profs site replacement; apply MedPYQ rules and site with its verified manual-review backend. Do not publish strict rules while old client writers remain live. Test as existing real users before ending maintenance. No live charges without explicit approval.
7. Monitor budget, invocation counts, RTDB data transfer, and failed webhook logs. Profs Spark database quotas still apply; no extra billing or migration on Profs. Refunds/chargebacks post-activation remain manual. Existing legacy status-only subscriptions require separate verified migration.

References: https://firebase.google.com/docs/database/admin/start ; https://firebase.google.com/docs/auth/admin/verify-id-tokens ; https://firebase.google.com/docs/functions/http-events ; https://firebase.google.com/docs/projects/billing/budget-alerts
