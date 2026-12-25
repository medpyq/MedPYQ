# MedPYQ — security and payment cutover

**Draft only. Do not publish the new database rules or merge the checkout before the following gates pass.** This full candidate replaces the supplied rule set, not merely the old additions example.

## Access design

- Verified administrators: the three addresses in the supplied rules, now consistent across the web pages. The owner must verify these accounts before rollout.
- Plus: admin grants a verified email, custom name, and end date (end of the admin's local day); complimentary Pro study access plus advanced cross-exam concept/deck views. No shared edits, imports, cache building, subscription changes, private admin data or other user data. Friends can modify their own progress. Revocation does not cancel an independent paid subscription.
- Paid: payment extends the existing `users/$uid/planExpiry` by the purchased number of 30-day months, updating existing `accessLevel`, `plan`, `lastPaymentId` and `subscription/status` fields together. No change to Flutter client routes; the hosted WebView will use the new website. If Flutter separately writes user roots or implements native billing, its compatibility still needs direct testing; the stricter rules intentionally deny a whole-profile owner overwrite.
- Legacy status-only active subscribers are temporarily supported to preserve access under supplied rules. **Do not trust these records as evidence of payment**: old rules allowed users to edit both status and expiry. Before cutover, export the database and reconcile actual Razorpay captured transactions, legitimate complimentary/admin grants, and expiry dates. Remove or correct unverified memberships. Long term eliminate status-only legacy access once data is reconciled. Existing clients writing unknown user fields must be audited before adding explicit whitelists; never allow arbitrary owner writes.
- Answers now need study membership; question edits expose current overrides to study members and edit history only to admins. Existing public config and authenticated previews/clinical data are preserved; confirm against Flutter use. Public static mock JSON remains public on GitHub Pages: moving licensed premium files behind Firebase rules or another authorized backend is needed if preventing direct public access matters. This draft does not migrate those files.
- `payment_orders` and `payment_order_limits` are server-only, and `verifiedPayments` is a server-owned receipt marker. Administrator can still manage legacy membership fields where authorized. No secret keys are in source.

## Automatic payments

Server creates a Razorpay order with the same five existing plan prices; Checkout receives an order ID. Server checks the signed order/payment pair plus Razorpay API order paid and payment captured, exact amount and currency, and no refunded amount at activation. A single transaction on the member record stacks expiry once per order, including simultaneous callback/webhook retries. A signed `payment.captured` webhook completes activation after a network interruption or closed browser. The payment page never writes subscription fields. No charge is initiated if server order creation fails.

No automatic post-activation refunds, chargeback revocation, old-payment reconciliation or recurring billing are implemented. Review refunds/chargebacks manually and preserve receipts if adjusting expiry. Google Form logging remains best-effort in the checkout callback; Firebase verified receipts are the activation record. The webhook may fulfill even if the form is not submitted.

## Staging and rollout

1. Backup production RTDB and rules. Check Firebase Usage; Cloud Functions deployment requires the **Blaze** billing plan. Confirm the account owner's billing consent. Use a separate Firebase test project and Razorpay test-mode credentials first.
2. Install Firebase CLI / supported Node 22, then `npm install --prefix functions` and `npm install --prefix rules-tests`. Retain generated lockfiles after reviewing dependency versions. Run local unit tests:
   ```sh
   node --test app-core.test.mjs question-sync.test.mjs membership.test.mjs functions/payment-core.test.cjs
   firebase emulators:exec --project demo-medpyq --only database "npm --prefix rules-tests test"
   ```
   Emulator gate not yet executed in this workspace (Firebase CLI/SDK and emulator not installed). Test logged-in guest/free/paid/expired/friend/admin and all four exams in a test Firebase project; verify Android WebView login, checkout/callback, session and progress. Review any other native paths before tightening writes.
3. Set secrets **directly in Firebase CLI/Secret Manager, never in chat or GitHub**:
   ```sh
   firebase functions:secrets:set RAZORPAY_KEY_ID --project medpyq-elearning
   firebase functions:secrets:set RAZORPAY_KEY_SECRET --project medpyq-elearning
   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET --project medpyq-elearning
   ```
   Use Razorpay test keys in staging; use live keys only after a completed staging test and owner approval. The webhook secret is independently generated and configured identically in Razorpay and Secret Manager.
4. Deploy only functions first (use staging project first; command below for approved production): `firebase deploy --only functions --project medpyq-elearning`. Configure Razorpay webhook URL from deployed `razorpayWebhook` output, event `payment.captured`, same secret. Turn on automatic payment capture in Razorpay. Test valid, tampered, wrong-account, duplicate, failed/authorized-but-not-captured, network disconnect, webhook retry, and renewal. Check functions logs without exposing payment credentials.
5. Coordinate checkout and security rules release during a brief payment maintenance window. Stop old direct client checkout first; reconcile any in-flight orders; apply approved rules with `firebase deploy --only database --project medpyq-elearning` after staging tests, then publish web changes and check both existing accounts and new payments. Do not leave old checkout live while strict rules are enabled and do not leave old permissive rules in place after a successful new checkout rollout.
6. After release, monitor successful fulfillment, RTDB download and Functions usage. Configure Cloud Billing budget alerts; they are not hard spending caps. Zero warm instances, bounded max instances, per-account order creation throttle, and only payment-event calls reduce cost. Existing static/CDN files remain there, optional FMGE paper snapshots are still separate.

Docs: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ ; https://firebase.google.com/docs/database/security/core-syntax ; https://firebase.google.com/docs/functions/config-env ; https://firebase.google.com/docs/functions/callable ; https://firebase.google.com/pricing
