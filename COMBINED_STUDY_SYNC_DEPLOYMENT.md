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
firebase deploy --only functions:syncProfsStudy,functions:reviewPaymentOrder,functions:verifyPaymentOrder,functions:razorpayWebhook --project medpyq-elearning
```
Only publish websites after verified server deployment. Profs users must have a native account with the same verified email as MedPYQ, otherwise the combined page explicitly reports that progress is not linked. No account is created or linked by a browser-supplied UID. Existing isolated combined-only read marks are not migrated automatically to avoid resurrecting reset progress.
Manual checks: Admin and Plus with same verified account in both apps; NEET-PG, INI-CET, CMS, FMGE and Profs bank; correct, incorrect, left, read, reset; refresh native bank and Combined Study; Profs theory answer and Markdown table display; Plus attempts work but direct edit request is rejected; Admin edit updates original bank and paper explanation; existing pending payment approval after checking payment in Razorpay; never pay again if already debited. Test Android WebView and website. 
