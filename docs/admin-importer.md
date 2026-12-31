# MedPYQ admin question importer

The importer accepts native question JSON, and the new Paper Studio adds an authorized PDF/image scan and AI draft path. See [Paper Studio](paper-studio.md). Both use existing Firebase authentication and server rules.

## Workflow

1. Sign in as an authorized administrator, select an exam and upload a native question array or grouped JSON.
2. Validate and preview. Each logical question ID appears once in preview, even when assigned to multiple subject banks.
3. Use **Edit question, subjects & chapters** to select chapter(s) from the curriculum. Switch subjects without clearing the previous selection. Apply edits to update the draft and revalidate. A draft can remove an incoming assignment, but cannot remove a chapter or subject record already in Firebase.
4. Review the batch and confirm the redistribution rights of all text and figures once.
5. Select **Download backup & import batch**. The browser initiates the exam-only backup download before the authenticated transaction. Keep the backup private; administrators can also manually download it first.
6. Confirm the resulting subject-record and chapter-update counts, and verify the affected chapter filters.

## Multiple subjects and chapters

Grouped JSON uses one record with the same ID and identical question content in each applicable subject. The `subject` field contains the precise syllabus chapter or an array of chapters specific to that subject. An importer preview shows the logical question once, and content edits apply to all incoming subject copies. The viewer matches every exact chapter in a canonical array, including subjects other than medicine.

The transaction appends new subject records and can add chapter metadata to an existing question only when its content matches. It never removes existing tags, overwrites existing question content, or resolves conflicting IDs automatically. Any fresh database change after preview stops the batch. Subscription rules and payment flows are unaffected.

## Validation

Run `node import-core.test.mjs` to check normalization, duplicate prevention, multi-subject grouping, multi-chapter assignments, metadata-only additions, and transaction planning. The browser and authenticated Firebase transaction must be checked on the live site before relying on import for a large batch.
