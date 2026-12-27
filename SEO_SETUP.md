# MedPYQ search visibility

Public information pages are indexed separately from the authenticated app. No login rules, Firebase permissions, payments, question content, progress or admin functionality are changed. robots.txt is only a crawler instruction, not an access control; static JSON already in the repository needs a separate security review if it contains premium material.

## After deployment
1. Add URL-prefix property `https://medpyq.github.io/` at https://search.google.com/search-console/ and verify with Google's HTML file or meta tag. Never commit a guessed verification token.
2. Submit `sitemap.xml` and inspect the home and the four exam URLs. Check that crawled content and links match the public page.
3. Track impressions, clicks, CTR and average position for branded and exam-specific queries. Use actual Search Console query data before choosing new pages.
4. Validate exam rules against current NBEMS, AIIMS, and UPSC bulletins; publish genuinely useful original study guides and permitted public samples. Do not mass-produce thin pages or publish paid questions.
5. Review mobile usability and Core Web Vitals with PageSpeed Insights. No guaranteed ranking or indexing timeline.

References: https://developers.google.com/search/docs/fundamentals/seo-starter-guide and https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
