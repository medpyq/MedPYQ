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
