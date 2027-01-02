# Combined Study scheduled tests

This isolated module adds a test-mode link to the existing Combined Study banner. An authorized administrator can open Admin test studio, upload a question array or complete test JSON, preview the import, download a draft, and schedule a test. All schedule inputs are interpreted in IST. On the test's start date, eligible students can start or resume their own single attempt. The latest start allows the full configured duration before the closing time. The server finalizes expired attempts when they are next opened; the browser also attempts to submit automatically when open. The authoritative deadline is never extended.

The upload template is downloadable from the studio. Questions must belong to a declared subject and topic. Correct answers accept A–F or a zero-based integer. Explanations are plain text; optional image URLs must be HTTPS. Option explanations and concept IDs are optional. Imported questions are private to the scheduled-test system and do not alter PYQ banks. A published test is immutable; a closed test can be copied to a new ID and schedule without overwriting historical attempts. Draft downloads are local JSON, not cloud drafts. Student time-on-question is client-reported; grading, deadline and submission are server-authoritative.

## Backend and data
`combinedTestApi` reuses the existing verified Admin/Plus identity policy on every call, validates revoked ID tokens, enforces Admin-only publishing, uses immutable private definitions, and grades only in the function. Explicit deny rules protect the catalog, definitions and attempts from direct database access. Existing access rules and other functions are unchanged. No new secrets or always-on jobs are required. The function requires the existing Firebase Admin database and authentication permissions. List results are capped at 300 catalog entries and 300 personal attempts; the module is intended for personal/small-group topic tests, not a large public exam service.

## Verification and release order
1. Run `node --test functions/combined-tests.test.cjs` and syntax checks.
2. Run the existing repository CI and database-rules emulator preflight. Against staging, verify Admin vs Plus vs guest, expired and revoked tokens, denied direct database reads, upcoming vs active tests, duplicate IDs, isolated user attempts, concurrent submission, expiry, network interruption and retry. Confirm answer keys/explanations are absent from active responses and present after submission.
3. Build hosting with `node hosting-prepare.mjs`. Inspect its allowlisted output, including the new HTML/module. Test signed-in Android WebView and mobile browsers.
4. Use authorized Firebase deployment credentials in the existing project. Deploy only the new callable and coordinated reviewed database rules, not unrelated functions:
   `firebase deploy --project medpyq-elearning --only functions:combinedTestApi,database`
   Confirm the callable is operational before publishing hosting.
5. Deploy the reviewed hosting artifact through the existing MedPYQ hosting process using `firebase.hosting.json` if that is the active production config. Verify https://medpyq.com/combined-study.html and the golden test-mode link after deployment. Do not assume a GitHub merge deploys Firebase automatically.
6. Rollback: remove the test-mode link or restore the previous hosting release; preserve the private test/attempt records and deny rules.

No production deployment or real Firebase integration test is implied by these instructions.

## AI prompt builder

In Admin Test Studio, select the intended test subjects, load the Combined Study curriculum, select chapters, set total and image targets, and auto-balance or edit the per-chapter counts. Copy/download the prompt to your chosen AI alongside the authorized Combined Study JSON export. The prompt uses the canonical unified curriculum IDs and chapter indexes, exact subject/topic quotas and the existing server schema, optionally including anonymous relevant completed-test aggregates. Current shared mappings are read with existing administrator access; unavailable mappings are identified as fallback to shipped curriculum. It does not send any data to an AI automatically. Review generated sources, answers and image permissions; import preview reports allocation and image shortfalls, not actual factual verification. Optional generationPlan and generationNotes are review metadata, not stored by the existing server. The release helper now includes combined-tests-prompt.mjs among its four isolated Hosting paths.
