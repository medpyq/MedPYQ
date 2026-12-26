# Combined Study synchronization release
Deploy the Profs rules BEFORE the MedPYQ study function and before publishing either website. Keep the Profs project on Spark. Retain the previous database rules and source commit for rollback; never restore an old database over newer payment/progress data.

Create one dedicated runtime (no downloaded credentials):
```bash
MED=medpyq-elearning
PROFS=mbbs-profs-prep48c
SA=profs-study-sync@$MED.iam.gserviceaccount.com
gcloud iam service-accounts create profs-study-sync --project="$MED" --display-name="Profs study synchronization"
gcloud projects add-iam-policy-binding "$MED" --member="serviceAccount:$SA" --role=roles/firebasedatabase.viewer --condition=None
gcloud projects add-iam-policy-binding "$PROFS" --member="serviceAccount:$SA" --role=roles/firebaseauth.viewer --condition=None
gcloud projects add-iam-policy-binding "$PROFS" --member="serviceAccount:$SA" --role=roles/firebasedatabase.admin --condition=None
```
The runtime has underlying Profs database administration IAM; code initializes a rules-scoped Admin SDK service identity. No payment service role or secrets are assigned to it. Limit IAM access to this identity. Append `PROFS_STUDY_RUNTIME=profs-study-sync@medpyq-elearning.iam.gserviceaccount.com` to the existing MedPYQ functions/.env.medpyq-elearning (preserve other params).
Deploy from the matching candidate release directories:
```bash
# Profs candidate root
firebase deploy --only database --project mbbs-profs-prep48c
# MedPYQ candidate root
npm install --prefix functions --no-audit --no-fund
npm --prefix functions test
firebase deploy --only functions:syncProfsStudy,functions:sharedStudyAccess,functions:openProfsBridge,functions:reviewPaymentOrder,functions:verifyPaymentOrder,functions:razorpayWebhook --project medpyq-elearning
```
Only publish websites after verified server deployment. Profs users must have a native account with the same verified email as MedPYQ, otherwise the combined page explicitly reports that progress is not linked. No account is created or linked by a browser-supplied UID. Existing isolated combined-only read marks are not migrated automatically to avoid resurrecting reset progress.
Manual checks: Admin and Plus with same verified account in both apps; NEET-PG, INI-CET, CMS, FMGE and Profs bank; correct, incorrect, left, read, reset; refresh native bank and Combined Study; Profs theory answer and Markdown table display; Plus attempts work but direct edit request is rejected; Admin edit updates original bank and paper explanation; existing pending payment approval after checking payment in Razorpay; never pay again if already debited. Test Android WebView and website. 

## Two-page candidate (coordinated release)
- Selection is now `combined-study.html`; its deck is the original `viewer.html?combined=1` (legacy `combined-qbank.html` redirects). The deck restores the selected sources/filters and last question from the signed-in MedPYQ user's private cloud records. Native MedPYQ full-bank resume also uses cloud preferences.
- Existing Profs and MedPYQ solved records remain canonical. No mirrored attempt copies, no deletion/migration of historical data. A verified user consents to link; Profs native account with the same verified email is necessary. A first-time MedPYQ user signs up/verifies, then links; no password or UID is passed to the other app. Other users must never see the shared entry.
- The third existing Profs admin is granted read-only shared study privilege (not MedPYQ admin, payment or editing privilege); all other eligible members require the existing central, active Plus invitation.
- The Profs homepage calls `sharedStudyAccess` from the existing MedPYQ study runtime using a native Profs ID token; the endpoint returns eligibility only. Deploy the new endpoint and updated `syncProfsStudy`, `openProfsBridge` before publishing either website. Use the actual Profs rules in its repository, not the old snapshot.
- Test with both project emulators/staging and verify Cloud Functions deployment/IAM first. Test sign-in from each platform, first-time MedPYQ registration, consent/unlink, incorrect/left/read/reset, cross-device resume, ordinary/expired/paid-only denial, Profs-only admin read access and Med admin edit isolation. Keep any current Firebase production rules/data unchanged until staged tests pass.
- Scope: the original MedPYQ viewer engine renders both sources. Native Profs solved state, bookmarks and notes are written in their original collections; MedPYQ records are unchanged. Existing Profs spaced-repetition entries are preserved. Mixed-deck bulk reset is disabled to avoid deleting native history; individual reset works and full reset remains in each original bank. Source-native tests, test history, recall scheduling, and Profs community reports/comments remain in their respective original workflows; no synthetic test histories or community records are created.

## Release checks
- Local regression tests: `node --test *.test.mjs functions/*.test.cjs` (49 passed).
- Real Firebase Realtime Database emulator: both rule suites (13 passed).
- Browser fixture: `CHROMIUM_PATH=/path/to/chromium node combined-browser-check.mjs` (passed; install Playwright locally first).
- Production credentials, real cross-project IAM, network, and live verified-account sign-in have not been exercised. Use a staging pair or controlled test accounts before merging or deploying. No production data or rules were changed during development.
