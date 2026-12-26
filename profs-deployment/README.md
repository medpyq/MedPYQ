# Profs Prep secure automatic payment activation — staging package

This is for the **separate MBBS Profs Prep Firebase project**, `mbbs-profs-prep48c`, not the MedPYQ Firebase project. The active Profs GitHub repository was found, but the connected account lacks write access. These files are staged in MedPYQ PR7 so its owner can review/copy the checkout, rules and backend. Do not deploy the Profs package to MedPYQ.

## What the provided checkout revealed

The existing Razorpay flow does not create a server-bound order or verify checkout signature/capture on a trusted backend. JavaScript from the student browser calculates the plan expiry, writes its own subscription and sends form data to a Google Apps Script. That direct browser subscription update would fail under the new rules; the UI also displays success on a failed Firebase write. Hence a coordinated replacement is necessary.

## Replacement

- Original page design, login and region/plan selection retained. Original prices: India ₹129/₹299/₹699, international $4/$9/$19, for 1/3/12 months.
- Authenticated Profs account creates a server-generated order. Backend selects plan amount/currency, validates signature on callback, verifies exact captured payment and paid order via Razorpay, and activates the original subscription schema server-side. MedPYQ bridge accounts cannot create or verify Profs purchases.
- Automatic activation (not manual approval) remains the Profs behavior; MedPYQ manual admin payment queue is separate. No student form, manual payment ID entry or checkout password beyond their normal Profs sign-in. Pending status shown honestly if callback fails. Signed webhook recovers on browser close, and status check recovers when a callback or webhook is interrupted. No user should pay again if already debited.
- Renewal adds calendar months to an unexpired active date, otherwise today's UTC date; clamps end-of-month rollover. Legacy date fields are preserved and new numeric expiry prevents expired new memberships from continuing to read banks. Existing legacy accounts without numeric expiry retain status-only compatibility until reconciled and migrated. Legacy self-written entitlements may not be trusted; verify existing genuine payments before replacing access dates.
- A protected payment receipt is stored atomically with the subscription in a single user transaction; retry and webhook races cannot extend twice. Order records contain account, original plan, exact amount and payment ID, visible to verified Profs admins in Firebase. No front-end payment secret.
- The original client-side Google Apps Script reporting endpoint is deliberately omitted: it accepted unverified client data, and callback-only reporting could miss webhook-fulfilled payments. Verified transactions are instead recorded in Firebase. If the existing Google Sheet remains required, implement a verified server-side integration with its actual Apps Script's authentication/contract; do not simply restore the unverified browser POST. Historical sheet rows are untouched.
- Refunds/chargebacks after activation are not automatically revoked by this package; reconcile manually. Old payments without a server-created order will not be processed by the new webhook. Keep support access and reconcile in-flight old checkouts at cutover.

## Staging and production sequence

1. Back up Profs database/rules and existing checkout. Confirm all three Profs admin accounts are email-verified. Install Firebase CLI, Node 22 and dependencies with `npm install --prefix functions` in this package. Run `npm --prefix functions test`. Verify the separately staged RTDB rules in emulator before deploying. Rules are mirrored from PR7's `profs.database.rules.json`.
2. Owner enables Firebase Functions with Blaze billing on the Profs project (or first uses an isolated staging project). No guaranteed zero costs; zero warm instances, max two per function, bounded gateway queries, no periodic jobs. Use test credentials in staging; deployment and secret access require owner permissions.
3. Set **Profs** Razorpay secrets with Firebase CLI, not in HTML, GitHub or chat:
   ```sh
   firebase functions:secrets:set PROFS_RAZORPAY_KEY_ID --project mbbs-profs-prep48c
   firebase functions:secrets:set PROFS_RAZORPAY_KEY_SECRET --project mbbs-profs-prep48c
   firebase functions:secrets:set PROFS_RAZORPAY_WEBHOOK_SECRET --project mbbs-profs-prep48c
   ```
   Use a fresh independently created webhook secret and the Profs merchant account. Substitute staging project for testing. Preserve any current Razorpay webhook and MedPYQ configuration.
4. From this folder, deploy the four Profs functions to the Profs test project, configure Razorpay signed `payment.captured` webhook to the deployed `profsPaymentWebhook` HTTPS URL, and automatic capture. Test browser callback/webhook, recovery after closure, failed payments, replay, renewal and both INR/USD prices. Confirm existing Profs login, page access, bookmarks, native paid subscriptions and Android WebView if applicable.
5. Production cutover: first deploy the Profs functions, disable old checkout for a short maintenance window, reconcile and protect any in-flight old transactions, publish the prepared target rules and replace the existing Profs repo's `checkout.html` with this candidate together. Keep the Profs portal unchanged. Verify end-to-end with a controlled real payment only when authorized. Do not apply stricter rules independently while the old checkout remains active, and do not restore the insecure owner-write permission as a workaround. Functions and rules in this folder are explicitly Profs-only.
6. Complete the Profs read-only MedPYQ bridge setup using `../PROFS_BRIDGE_DEPLOYMENT.md` in PR7. Check guest/free/Pro/Plus/Admin roles and both projects' security-rule tests.

References: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps ; https://razorpay.com/docs/webhooks/validate-test/ ; https://firebase.google.com/docs/functions/config-env ; https://firebase.google.com/docs/database/security/core-syntax
