# MedPYQ search visibility

Public information pages are indexed separately from the authenticated app. No login rules, Firebase permissions, payments, question content, progress or admin functionality are changed. robots.txt is only a crawler instruction, not an access control; static JSON already in the repository needs a separate security review if it contains premium material.

## After deployment
1. Add URL-prefix property `https://medpyq.com/` at https://search.google.com/search-console/ and verify with Google's HTML file or meta tag. Never commit a guessed verification token.
2. Submit `sitemap.xml` and inspect the home and the four exam URLs. Check that crawled content and links match the public page.
3. Track impressions, clicks, CTR and average position for branded and exam-specific queries. Use actual Search Console query data before choosing new pages.
4. Validate exam rules against current NBEMS, AIIMS, and UPSC bulletins; publish genuinely useful original study guides and permitted public samples. Do not mass-produce thin pages or publish paid questions.
5. Review mobile usability and Core Web Vitals with PageSpeed Insights. No guaranteed ranking or indexing timeline.

References: https://developers.google.com/search/docs/fundamentals/seo-starter-guide and https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics

## Custom domain cutover (required before merging)
- Verify medpyq.com ownership in GitHub account Pages settings via its provided TXT record before changing DNS; configure the MedPYQ repository Pages custom domain, not the separate assets repository.
- Keep existing Firebase projects and authDomain values, add medpyq.com and www.medpyq.com to authorized domains as needed for both projects; retain old domain while transitioning. Check Google Cloud API key HTTP referrer restrictions and Razorpay allowed website origin. Do not copy or change any user IDs/progress/rules. Browser-origin session and local storage will not transfer automatically; users can log in using the same email.
- Preserve https://medpyq.github.io/assets/ and jsDelivr image URLs (separate repository); must test sample direct/fallback URLs from both web origins. Keep Profs origin in its CORS allowlist unchanged; test existing old combined link redirects to equivalent new path and then update Profs entry link separately if useful.
- Verify HTTPS, old deep-link redirects including query parameters, web login/free demo, Pro QBank/images/explanations, admin importer and payment screens, paid status and progress, MBBS Profs combined access and both-way progress; verify no new charge by using existing sandbox/test payment if available.
- Verify push notification subscription on the new origin; existing browser permission and service worker registration are origin-scoped. Re-enable if needed. Preserve existing web origin for rollback. Avoid replacing unrelated DNS MX/TXT records, nameservers or other services.
- Remove only conflicting web routing records after saving exact old values and verifying rollback; enforce HTTPS once provisioned. Old Blogger URLs such as /p/about.html need explicit redirects/compatibility if possible, not blanket homepage redirects. Submit new sitemap only once the canonical site serves these URLs with HTTP 200.


## Preflight audit — 2026-12-27 (not a release approval)

### Hosting eligibility and cutover hold
- The current application offers paid QBank access and Razorpay checkout. GitHub Pages usage terms restrict hosting online businesses, sites primarily facilitating commercial transactions or commercial SaaS; see https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits and https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features . Obtain clarity from GitHub Support before using Pages for the paid application, or use Firebase Hosting (or another suitable static host) with the GitHub repository as the source. Keep the SEO canonical host unchanged regardless of hosting provider.
- Hostinger hPanel inspected successfully. No DNS or repository Pages changes made. GitHub browser settings are still awaiting account authentication. Do not point DNS at GitHub before ownership verification and repository configuration.

### DNS rollback snapshot (Hostinger)
Current authoritative nameservers displayed: `ns1.dns-parking.com`, `ns2.dns-parking.com`. Existing website records, TTL 300:
| Type | Name | Current value | Candidate GitHub Pages value (ONLY if eligible and verified) |
|---|---|---|---|
| A | @ | 216.239.32.21 | 185.199.108.153 |
| A | @ | 216.239.34.21 | 185.199.109.153 |
| A | @ | 216.239.36.21 | 185.199.110.153 |
| A | @ | 216.239.38.21 | 185.199.111.153 |
| CNAME | www | ghs.google.com | medpyq.github.io |

Preserve unrelated existing Google verification CNAME, MX/TXT records, nameservers and any other services; record exact current zone/redirect settings immediately before cutover. Never add simultaneous conflicting old/new website A records or wildcard CNAMEs. On rollback restore DNS and the prior hosting/forwarding configuration, not DNS alone. GitHub instructions: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site .

### Code audit: static evidence, not live verification
| Integration | Evidence and required acceptance test |
|---|---|
| Firebase identity & membership | `index.html`, `viewer.html`, `test-engine.html` and the importer keep medpyq-elearning; combined adapter uses the original Profs project. Retain all UIDs and memberships. Confirm both project's authorized domains/API-key referrer rules and test email/password, email verification, reset and free/Pro/Admin/Plus entitlements without changing rules. |
| Active device sessions | `index.html`, `viewer.html`, `test-engine.html` use localStorage `medpyq_session_id` and cap the server-side active_sessions map at two. The new origin creates a fresh ID and can evict an older device session. Have users finish tests before cutover; warn about re-login and possible device session replacement. Do not wipe active_sessions globally. |
| Saved progress and unfinished tests | `viewer.html` prefers cloud resume, `test-engine.html` reads completed history from Firebase, but in-progress test timer/answers, quiz handoff and preferences use local/session storage. Verify submitted history, bookmarks/study progress and resume after new-origin login; unfinished local test data will not automatically transfer, so schedule downtime or implement a separately reviewed migration. |
| Images | `medical-images.js` pins the separate assets Pages origin and jsDelivr fallback. `combined-native-adapter.mjs` resolves Profs relative assets against the original Profs site. Do not move assets or change either base. Check direct and fallback image loads, explanation HTML and Profs figures from canonical host. |
| Combined Study | `combined-native-adapter.mjs` uses Firebase callable openProfsBridge/syncProfsStudy and native Profs custom token. `functions/index.js` restricts sharedStudyAccess CORS to the Profs origin, which is intentionally unchanged. Verify native and combined views with same verified account; update inbound Profs deep links only after confirming equivalent paths/query parameters and bidirectional progress. |
| Payments | `premium.html` uses Razorpay checkout with existing createPaymentOrder/verifyPaymentOrder functions; backend payment webhook and Profs payment API are independent of the frontend hostname. Keep existing webhooks, credentials and backend unchanged; verify Razorpay domain approval and use existing test-mode/sandbox only. Do not perform live charge or edit membership to test. |
| Notifications | `index.html` registers relative sw.js; service worker and notification permission are origin-specific. Test registration and existing admin notification workflow at the new domain; don't assume old subscriptions transfer. |
| SEO and security | Firebase rules preflight passed on original PR head. Public repository still contains test JSON; robots.txt does not protect these files. Review their intended visibility before advertising the public site. Verify public guides/canonicals/sitemap and authenticated routes individually. |

**Release gate:** No merge/domain cutover until hosting suitability, authenticated provider settings, both projects' authorizations, payment domain configuration, canonical HTTPS, old deep links, real browser smoke tests and rollback are verified. Document test account type, expected/observed behavior and date; never record user passwords, tokens or actual account data.

## Provider access and Firebase Hosting preparation (follow-up)
- Google sign-in to GitHub using Educate India Institute succeeded; GitHub user `educateindiainstitute-oss` has **read** permission on `medpyq/MedPYQ` (confirmed via repository permissions; Settings unavailable). Use repository owner's existing sign-in for Pages admin; no access grants made.
- Firebase console access succeeded for both projects. MedPYQ authorized domains include `medpyq.com`, `medpyq.github.io` and default Firebase domains; Profs contains `Medpyq.com` and `mbbsprofsprep.github.io` plus defaults. Neither shows `www.medpyq.com`. Prefer canonical apex redirect before login; only authorize additional owned hosts if needed. No authentication settings changed.
- MedPYQ Firebase Hosting shows first-use onboarding, not a deployed site. Existing project is `medpyq-elearning` (Blaze); review hosting quotas and usage costs. Keep old GitHub Pages operational until cutover tests pass. Use one production canonical host at a time; Pages hosting eligibility must be confirmed.

### Firebase Hosting candidate (not deployed)
Separate `firebase.preview.json` and `firebase.hosting.json` contain only Hosting settings. Original firebase.json, database rules, backend, webhooks and assets unchanged. Explicit artifact builder lists 76 client files including 26 already-public paper JSON candidates; it refuses to build without review of licensing and intended unrestricted access of every paper. Generated folder is gitignored. It excludes backend code, rules, configs, docs and tests and fails on changed paper inventory or existing output folder. Synthetic local fixture passed these checks, not a live integration test.

1. From a fresh checkout of the approved PR head run `node hosting-prepare.mjs` to list papers requiring review. If every listed paper is explicitly approved for unrestricted public hosting, run `node hosting-prepare.mjs --reviewed-public-papers`. Otherwise move protected data behind authorized Firebase access and update the app separately before publishing.
2. Authorized temporary public preview: `firebase hosting:channel:deploy pr40 --expires 7d --project medpyq-elearning --config firebase.preview.json`. Preview config sends all-page noindex. The preview is still publicly reachable and talks to live Firebase; use test accounts, never initiate live checkout or change real users' progress. Verify images, login/reset, demo/Pro/Plus authorization, Profs bridge, test resume, old paths and console errors.
3. Only after release readiness, run `firebase deploy --only hosting --project medpyq-elearning --config firebase.hosting.json`. This command must not deploy database or functions. Production config drops preview noindex and includes targeted legacy About redirect.
4. Use Firebase custom domain wizard for exact DNS values and certificate setup, not GitHub Pages IPs. Keep apex canonical and configure www redirect only after tests. Do not mix provider records. Submit sitemap after confirming HTTPS and all integrations.

References: https://firebase.google.com/docs/hosting/full-config ; https://firebase.google.com/docs/hosting/manage-hosting-resources ; https://firebase.google.com/docs/hosting/custom-domain .

## GitHub domain ownership verified (2026-12-27)
- Owner `medpyq` authenticated successfully via Google. Repository Pages settings show the site currently published from `main` / root at `https://medpyq.github.io/MedPYQ/`; custom domain is currently empty.
- Added the GitHub-provided TXT record at `_github-pages-challenge-medpyq.medpyq.com` in Hostinger after owner approval. GitHub displayed **Successfully verified medpyq.com**. Keep the verification record in DNS. The original four Google A records and the www CNAME were confirmed unchanged after this addition.
- No Pages custom-domain association, production routing, auth, payment, database or app settings changed. Next: review public paper visibility, stage Firebase preview and verify integrations, choose canonical host, then coordinate a routing cutover with rollback. GitHub Pages use for the commercial app still requires eligibility confirmation.


## Static exam-paper audit — release blocker (2026-12-27)
Read-only audit of all 26 root exam JSON files on the public main branch: 5,020 question objects, 5,020 with answer fields and nonempty explanations (6 CMS files/720, 10 INI-CET/2,000, 9 NEET PG/2,100, 1 legacy mock/200). 25 are listed in the test catalog; the legacy mock is not. These are publicly retrievable via the repository regardless of app login. The test engine fetches static files for non-FMGE tests after its UI membership check; admin demo publishing also fetches the static files. Firebase rules cannot protect static files. Do not approve the current public-paper hosting builder or publish its preview.
 
Remediation requires a separate reviewed code/data migration:
- Inventory and validate question IDs, order, counts, image references, options, answers and explanations; back up source data privately. Review legacy mock usage before retiring it.
- Add authenticated premium paper storage for NEET PG, INI-CET and CMS with server-enforced verified admin / unexpired Pro / existing verified Plus entitlement checks. The current test_papers rule covers FMGE only and its schema requires 150-question parts; do not reuse it unchanged for papers with different counts. Preserve FMGE behavior.
- Update test engine and admin demo publisher to read the authorized source, preserving catalog/history identifiers (including filename identifiers), existing free demo selection and registered-user-only demo reads. No public static fallback for premium papers. Review cache/service-worker behavior and sign-out/expired access.
- Test in emulator or isolated staging first: anonymous, free, expired Pro/Plus, active Pro/Plus, verified admins, direct reads, writes, demo selection, image references, history, resume and Combined Study. Verify no protected file in any new public artifact; verify payment and both Firebase projects separately.
- Before restricting the original repository or removing legacy Pages hosting, validate replacement hosting and rollback plan, repository/Pages eligibility, old deep links, separate image asset origins and automation access. Public Git history or copies may remain accessible even after deleting current files; repo visibility/history/fork/cache remediation requires owner approval and cannot guarantee revocation of past copies.
- Keep production unchanged until approval and validation; do not use the prior --reviewed-public-papers flag. The owner has approved only the audit at this stage, not data/rules/repository visibility changes. No live integration tests or production writes performed in this audit.


## Protected-paper implementation candidate — supersedes prior public-paper build instructions
The owner approved preparation of the security migration. The draft now uses protected_test_papers/{exam}/{stable filename without extension} for the 26 legacy JSON papers. A JSON string payload preserves ordering, nulls, HTML, image links and all existing fields exactly without RTDB key normalization. The catalog, original filename history IDs, FMGE, demo publishing behavior, and paid/admin/Plus/shared Profs study access remain unchanged. All browser clients are denied writes to the new path. The hosting builder has no public-paper override; the draft deletes the 26 root data files. **Do not merge until the production data and authorization have been verified.**
 
Staging and cutover sequence:
1. Make a private backup and checkout the original data from pinned main commit `e63bf59bdf362d14e1680750e9cdbc237f541849` in a separate directory. The migration tool validates the exact 26-file inventory, counts, options and IDs, emits a private JSON artifact with per-paper SHA-256 and refuses to overwrite. Run from new draft checkout: `node prepare-protected-papers.mjs /path/to/legacy-checkout /path/to/private-dir/papers.json`. Keep output out of every repo and hosting directory. No network or write to Firebase occurs.
2. Use isolated emulator/staging, run unit and Rules tests, then import the artifact to /protected_test_papers with authorized operator IAM. For actual production, first independently verify the live project/instance, back up and compare deployed rules with repo, confirm target node absent, and secure explicit rollout approval. Firebase CLI database:set replaces its destination; never target root or an existing populated path. Upload with dedicated /protected_test_papers destination only. Read back privately and compare every record and SHA-256 against the artifact; verify exact original question order and image links. Do not print or commit data.
3. Test current and expired Pro/Plus, free, guest, both verified MedPYQ admins and verified shared Profs admin; test demo publisher, historical reviews, resume, custom/FMGE flows, all integrations and domain-specific settings on staging. Verify rules preflight CI. Only then deploy narrowly reviewed database rules and data to the same production project, with verified backup and rollback, before replacing old app code. Existing app remains on static files until code cutover. No production mutations or repository visibility changes were made by preparing this draft.
4. Build via `node hosting-prepare.mjs` from clean draft; preview is a public client artifact with authenticated database paper reads. Verify old links and canonical HTTPS before cutover. After verified cutover, coordinate removal of historical exposure (repository visibility/history, former Pages, mirrors, cached copies) and separate assets. Public Git history persists even if files are deleted from new HEAD; cannot guarantee prior copies are revoked. Do not make the repo private or disable Pages while old production still depends on it.
