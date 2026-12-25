# MedPYQ reliability and performance audit

Scope: home, QBank navigation, exam tests, custom quizzes, analytics, recall, discussions, membership and importer. Guest navigation was checked on the live GitHub Pages project URL. Authenticated flows and production Firebase rules could not be verified. No existing questions, assets, paid accounts, database records or rules have been modified by this change.

## First pass (this PR)

- Dashboard: load Chart.js only on Analysis; short-lived, account-scoped read coalescing; no medicine-bank request for guests; explicit retry and empty state for QOTD; subject mastery visible even before first mock.
- Tests: stable test IDs including each FMGE session/part, correct exam metadata for history and bookmarks, absolute deadline, paper-specific recovery, save status and retry, review validation against stored question order, explicit incomplete-paper prompt. Custom quiz records appear in Analysis but historical random-quiz replay is not included. Existing custom-practice scoring (+4/-1) is preserved; FMGE full papers remain +1/0. Custom quiz handoff uses sessionStorage instead of unscoped persistent question payloads.
- Custom quiz: four concurrent subject reads, fair shuffle, CMS subject list restricted to supported subjects.
- QBank: parallel independent reads for questions/bookmarks/solved progress; only the membership fields are requested rather than the full account node.
- Active Recall: authenticated SDK reads and bounded concurrency, indexed lookup per subject, stale request guard, and truthful completion if cards cannot be loaded.
- Discussions: plain-text rendering and scoped listener cleanup on card changes/close. Existing discussion authorship and authorization rules remain unchanged.

## Next improvements (separate migration)

1. Verify all deployed Firebase security rules with the Emulator Suite (guest, free, paid, expired, admin, other user's UID). Separate server-owned subscription/role data from user-writable progress; use consistent server-authoritative entitlements. Review public static mock JSON and image access against the desired licensing/access policy. UI gates are not access-control rules.
2. Create a paper-specific read model for each FMGE session and part, backed by one canonical question record per ID. Keep subject/chapter indexes as references. Update the importer to maintain the read model atomically and run a non-destructive reconciliation before switching readers. Existing full-bank reads are still expensive; caching only avoids repeated reads during a short dashboard session.
3. Add paginated QBank and search indexes, separate test summaries from answer sheets, lazy-load linked question data, compress images and load below-the-fold assets on demand. Avoid caching premium content in shared/public caches.
4. Split the large HTML files into shared modules for data access, authentication, exam catalog, rendering and UI. Add automated browser tests and a Firebase emulator fixture. Measure first-load time, downloaded bytes, QBank open time and test start time on a representative mobile connection before/after.
5. Review device-session concurrency, transactional streak updates, payment fulfillment, comment/report moderation, bookmarks across multi-tagged question IDs and importer validation/rollback. Do not change production subscription rules or data until these are tested.

## Regression checklist before merge

- Guest: home, QBank, Tests, QOTD message, login gate.
- Free/expired/paid/admin: access behavior agrees across dashboard, viewer and test engine.
- Test: start, background/reopen, reload and resume, submit, fail/retry save, review and reattempt; check correct/incorrect/skipped calculations; verify FMGE Part 1 and Part 2 are distinct in history.
- Quiz: all/unattempted/incorrect, supported CMS subjects and empty selection, FMGE deduplication, custom quiz summary and current-session review.
- Analysis: no mocks but QBank practice, several exam histories, chart CDN failure, fast exam switching.
- Recall: due/all modes, missing or inaccessible questions, legacy January references, save review schedule.
- QBank: filters, bookmarks, solved persistence, discussion edit/delete, switching cards and links.
- Importer: preview and dry-run with a synthetic fixture; no real import in this audit.

Local checks: `node --test app-core.test.mjs` (7 tests) and `node --check` for extracted JS scripts from all four modified HTML documents. These are not substitutes for signed-in browser tests or rules tests.
