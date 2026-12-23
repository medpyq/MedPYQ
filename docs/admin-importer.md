# MedPYQ admin question importer (review)
 
This is a staged change, not a production migration. It accepts native question JSON, not raw PDFs. The importer opens from the existing administrator modal and uses the existing Firebase sign-in and database permissions.

## Workflow

1. Sign in as an authorized administrator.
2. Select the examination and upload a native question array or a grouped JSON document using `{"subjects":{"anatomy":[...]}}`.
3. Validate, preview and edit drafts. Subject tags must match the existing curriculum. An edit to shared question content is applied to matching incoming subject copies.
4. Verify authorship, distribution permissions and image reuse rights. Do not import unlicensed source content; modifying a third-party explanation is not by itself authorization.
5. Download and privately retain the exam-only pre-import backup.
6. Explicitly confirm and append. The import aborts when the database changes after review or conflicts with existing data; it does not intentionally overwrite existing questions.
7. Re-read the affected subject and verify test/recall rendering.

The package includes scoped explanation formatting and subject/placeholder handling fixes. AI OCR, image rights verification, asset upload automation, and full-test registry integration are separate tasks.

## Validation

Run `node import-core.test.mjs` for local core tests. The import planner was dry-run against an exported FMGE placeholder structure with synthetic data. Inline script syntax checks passed. Live Firebase and browser end-to-end testing remain required before merge. Keep database backups private.
