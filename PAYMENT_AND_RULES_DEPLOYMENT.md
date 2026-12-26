# MedPYQ — automatic verified payment requests, manual admin activation

**Draft only. Do not publish the new database rules or merge the checkout before the staged tests pass.** The user corrected the actual live rule set: only `users`, `question_banks`, `question_edits`, `comments`, and `cross_links` were defined; paid access uses `accessLevel` and `planExpiry`. The newer candidate is based on that actual rule set, not the previously supplied unrelated rules.

## Access design
- Verified administrators: the two email addresses in the corrected rules, consistent across web UI, RTDB rules and review function. Verify these accounts before rollout.
- Plus is complimentary all-study access, with admin-selected verified email, name and expiry; no purchase or shared-content editing. Paid Pro remains independent; revoking Plus doesn't cancel paid access.
- Paid access uses actual legacy fields `users/$uid/accessLevel`, `planExpiry`, `plan`, `lastPaymentId`, and `updatedAt`. Status-only records do not establish access. No browser (including admin) can write membership or payment queue records. Admin approves through authenticated callable function.
- Old rules permitted arbitrary owner writes at the user parent. Before cutover, backup data and reconcile historical Razorpay captured transactions and legitimate member expiry dates; existing self-written entitlements cannot be independently trusted. New rules preserve owner reads and explicit progress writes, not arbitrary parent writes. If Flutter has native writes outside the web routes, test them and add explicit safe fields rather than restoring broad writes.
- Question bank/overrides/cross-links require study access; admin-only edit history; authenticated comment reading remains. Existing public static test JSON is still accessible from GitHub Pages; rules alone cannot protect it.

## Student flow (no extra submission)
1. Sign into MedPYQ, choose a plan, pay via Razorpay. The original five prices are unchanged. No additional name/city/phone form, screenshots or entered payment IDs.
2. Server-generated order is bound to Firebase UID. Checkout callback validates HMAC, and server confirms paid order, captured payment, correct amount/currency, no refunds. A signed `payment.captured` webhook performs the same check if the browser closes.
3. Verified payment creates one `payment_requests/$orderId` record with status pending. No activation, including on webhook retry. The queue persists even if push delivery fails; the student sees pending status. The old external Google Form is no longer used because the verified queue replaces it.
4. Admin sees pending count and opens `admin-payments.html` from the app. Payment ID, account, plan, exact amount and time are visible. Explicit confirmation calls `reviewPaymentOrder` (requires a verified authorized admin). It rechecks Razorpay and atomically extends current expiry using a server-only order receipt to prevent double extension from retries. If the transaction succeeds but updating the queue fails, retry after a two-minute processing lease expires; the existing receipt prevents granting twice. Rejecting does not refund; contact the member and arrange refunds manually.
5. Where supported, Firebase Cloud Messaging sends an admin payment alert using existing FCM registration. Enable via the Admin menu on a compatible browser. One most recently registered token per admin account; Flutter WebView push may not be supported, and delivery is best effort. The live in-app queue is always the source of truth. Do not expose push credentials to clients.

## Staging and rollout

1. Verify account owner consents to Blaze billing (required for Firebase Functions deployment). Use a separate Firebase test project and Razorpay test-mode credentials. Backup live database and rules; reconcile existing purchases.
2. Install Node 22 and Firebase CLI; then `npm install --prefix functions` and `npm install --prefix rules-tests`. Review generated dependency lockfiles.
   ```sh
   node --test app-core.test.mjs question-sync.test.mjs membership.test.mjs functions/payment-core.test.cjs
   firebase emulators:exec --project demo-medpyq --only database "npm --prefix rules-tests test"
   ```
   Emulator and signed-in browser/Flutter tests have not run here. Exercise free/paid/expired/friend/admin and four exams, login and personal progress, Android WebView payment return/UPI, duplicate callbacks/webhooks, payment captured but not approved, unauthorized/replayed approvals, rejection, notification permission/delivery, and renewal.
3. Set Razorpay credentials in Firebase CLI/Secret Manager **never chat or GitHub**. Substitute staging project for staging:
   ```sh
   firebase functions:secrets:set RAZORPAY_KEY_ID --project medpyq-elearning
   firebase functions:secrets:set RAZORPAY_KEY_SECRET --project medpyq-elearning
   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET --project medpyq-elearning
   ```
4. Deploy functions only in staging first. Configure Razorpay `payment.captured` webhook to deployed `razorpayWebhook` URL, same independently generated webhook secret, automatic capture enabled. Confirm capture triggers queue and push but not membership; confirm admin click is the only activation path. Test older in-flight orders separately; backend ignores unknown order IDs. Verify post-activation refunds/chargebacks manually; not automatically revoked.
5. After approval, coordinate production payment maintenance window, stop insecure old checkout, confirm in-flight transactions, deploy approved functions, publish approved rules and new website together, verify payment flow and account access. Commands: `firebase deploy --only functions --project medpyq-elearning`, `firebase deploy --only database --project medpyq-elearning`. Do not publish strict rules alone while old checkout is live.
6. Zero warm instances, bounded maximum instances, order throttle, payment-triggered functions instead of periodic reads, one bounded query for admin pending queue. Monitor Firebase/Cloud costs; Blaze is pay-as-you-go and no guaranteed zero costs. Set budget alerts and consider spend caps where appropriate (a cap may pause payment functions, so monitor/communicate interruptions).

Docs: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ ; https://firebase.google.com/docs/database/security/core-syntax ; https://firebase.google.com/docs/functions/config-env ; https://firebase.google.com/docs/cloud-messaging/server-environment ; https://firebase.google.com/pricing

## Shared Profs payment backend
The owner approved Blaze only on MedPYQ. Deploy the Profs native payment API and webhook to MedPYQ under separate service account and separate secret names; Profs project remains Spark. See SHARED_FIREBASE_DEPLOYMENT.md and Profs PR #1. Do not deploy MedPYQ functions to Profs.
