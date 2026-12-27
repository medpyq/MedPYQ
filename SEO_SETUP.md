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
