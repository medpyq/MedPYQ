# MedPYQ Admin Paper Studio
The existing Admin Question Importer now contains Paper Studio. Its public access label is **Pro**. Private complimentary entitlements continue to work under the original subscription checks.

## Administrator workflow
1. Open Administration → Admin Paper Studio (admin-importer.html). Choose exam, year, session, part, question count and duration.
2. For an authorized source, select one PDF or ordered page images. The PDF is rendered locally. Confirm rights before sending page images to the configured AI or uploading public figures.
3. Choose **Scan current page**, **Scan from current page to end**, or **Copy AI prompt** and paste strict JSON generated in an external AI chat. Native JSON import remains available. Scan one page at a time when cross-page stems or answer keys need manual merging. Interrupted scans preserve earlier draft rows while the page remains open. Use Save draft JSON for durable recovery; store it privately.
4. **Check draft & flagged questions** identifies missing numbers and fields, uncertainty, repeated stems and pending pictures. Each source question gets one ID and exact catalog chapter assignments; AI suggestions are not guaranteed medically correct. Review flags, source numbering, answers and tags; edit JSON or use the existing preview's editor. The importer rejects conflicting IDs, stale plans and incomplete records.
5. **Preview figure crops** allows normalized coordinates to be corrected. **Upload & verify figures** crops original rendered pages, creates WebP, uploads to the fixed medpyq/assets repository and inserts commit-pinned jsDelivr URLs in the stem, options or explanation. It checks the CDN actually loads before review. Public assets must be authorized for public redistribution. A restored draft with a source fingerprint requires the matching PDF/images again for remaining crops.
6. **Prepare review** allocates IDs against the latest exam bank (historical FMGE ranges remain reserved), validates a full consecutive paper, and shows the native QBank preview. IDs are provisional until the conflict-checked bank transaction commits; concurrent imports cause a revalidation instead of overwriting.
7. Approve publication once reviewed. A private exam backup downloads before the existing append-only bank transaction. The transaction updates study indexes and the content revision. New examination papers are then registered by the server in the protected paper store; only paper title, count, exam, session label, year and duration are public. The Tests tab reads the dynamic catalog. If the second stage fails, QBank additions remain; retry approval or restore and revalidate the saved draft with its IDs. The static historical catalog retains its original test IDs. Existing FMGE paper caches are rebuilt by the existing importer; historical non-FMGE static tests are not replaced.
8. The existing scheduled Teen Patti refresh observes the changed exam revision. Global Tag Manager can review concept suggestions. No existing student data, exam files, payment rules or Pro entitlements are migrated.

## Deployment and verification
Deploy from the checked-out reviewed branch. Existing `MEDPYQ_ASSETS_TOKEN` must be scoped to the asset repository and have content-write permission. Configure a Gemini API key in Secret Manager, not source code or the client, using the CLI's interactive secret prompt:
```sh
firebase functions:secrets:set MEDPYQ_PAPER_AI_KEY --project medpyq-elearning
firebase deploy --only functions:scanStudioPage,functions:uploadStudioFigure,functions:publishStudioPaper --project medpyq-elearning
firebase deploy --only database --project medpyq-elearning
node hosting-prepare.mjs
firebase deploy --config firebase.hosting.json --only hosting --project medpyq-elearning
```
Verify the configured runtime identity can verify revoked Firebase ID tokens and has the needed database access. If only using the external AI prompt workflow, no Gemini requests are made, but deployment of the scan function still requires its secret.

Before using a full exam, test with a small authorized dummy PDF on a non-production Firebase project or an emulator. Confirm source scan, crops, CDN fetch, repeat upload, cancellation, invalid JSON, multi-subject classifications, guest/free denial, legitimate Pro access, paper resume/history, and retry after a failed catalog publication. Do not use a production paper as a destructive test.

Local tests:
```sh
node import-core.test.mjs
node paper-studio.test.mjs
node --test functions/paper-studio.test.cjs
```
Run the existing Firebase rules CI preflight/emulator tests as well. A mobile browser and authenticated live AI/asset/database test are required before production release.

## Deliberate limitations
- No published question or historical test is overwritten; a dedicated review-aware rollback/unpublish workflow is not included. Backups and retry exist, but restoring a full bank manually could erase concurrent edits; never blindly restore one.
- Draft downloads are manual, not automatic cloud storage. Source PDFs are not persisted or uploaded to GitHub.
- One page at a time to the AI; ambiguous multi-page questions and missing answers/explanations require manual review. The classifier uses existing chapter names, not new curriculum IDs. Scoring continues to use the existing exam-specific test-engine settings.
- GitHub figures are public and upload precedes database publication. Unused figures can remain after abandoned drafts. No automatic deletion of public assets, as they may be shared by existing papers.
- The scanner is an external paid API when configured; copying prompts avoids additional direct API consumption by MedPYQ. PDF.js is loaded from a version-pinned CDN.
