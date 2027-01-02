#!/usr/bin/env python3
"""Targeted education-page UI/content patch; safe to reapply on a newer live checkout."""
import re

PAGES = ["404.html","about.html","admin-curriculum.html","admin-free-access.html","admin-importer.html","admin-marketing.html","admin-payments.html","admin-tags.html","admin-usage.html","auth-action.html","combined-study.html","contact.html","donate.html","fmge.html","index.html","inicet.html","neet-pg.html","premium.html","privacy.html","pro.html","quiz.html","recall-engine.html","start.html","study-anaesthesia.html","study-anatomy.html","study-biochemistry.html","study-cfm.html","study-fmt.html","study-guides.html","study-medicine.html","study-obg.html","study-pathology.html","study-pharmacology.html","study-physiology.html","study-surgery.html","test-engine.html","upsc-cms.html","viewer.html","combined-tests.html"]
CSS_LINK = '<link rel="stylesheet" href="/medpyq-page-polish.css?v=1">'
ADMIN_SCRIPT = '<script type="module" src="/medpyq-admin-test-summary.mjs?v=1"></script>'
COVERAGE_MARK = 'data-medpyq-pro-coverage'
EXAMS = {"neet-pg.html":"NEET PG","inicet.html":"INI-CET","fmge.html":"FMGE","upsc-cms.html":"UPSC CMS"}
ABOUT = '''<p>MedPYQ is an independent medical exam preparation platform for students and graduates. Practise from previous-year questions, understand the explanation behind each answer, and use your performance to guide revision.</p>
          <section class="medpyq-pro-coverage" data-medpyq-pro-coverage="1"><h2>What is available on MedPYQ Pro?</h2><p>Access the updated available papers and subject-wise question banks for all four supported examinations.</p><div class="medpyq-coverage-grid"><a href="neet-pg.html">NEET PG</a><a href="inicet.html">INI-CET</a><a href="fmge.html">FMGE</a><a href="upsc-cms.html">UPSC CMS</a></div><p>Review detailed explanations and images where provided, attempt available previous-year papers in timed test mode, build custom practice sessions, bookmark questions, use active recall, and review your performance.</p><p>Available content and tools can vary by examination and account. Explore the current catalogue in the app.</p></section>
          <h2>Study with a clear purpose</h2><p>Choose a subject or paper, attempt questions, review the reasoning, and return to weaker concepts. Combined Study brings overlapping medical topics together where available on your account.</p>
          <div class="disclaimer-box"><strong>Note on additional features:</strong> Pro subscriptions provide access to the premium question bank. Additional tools such as mock tests and analytics are complimentary features when available and may change. No exam rank or passing score is guaranteed.</div>
          <p><a href="pro.html">Explore MedPYQ Pro</a> · <a href="study-guides.html">Study guides</a> · <a href="contact.html">Support</a></p>'''
def once(source, old, new, label):
    if new in source:
        return source
    if source.count(old)!=1:
        raise ValueError("Unexpected markup for "+label+"; refusing to overwrite live content")
    return source.replace(old,new,1)

def patch(path, source):
    if path not in PAGES:
        raise ValueError("Not an allowlisted education page")
    if not re.search(r"</head\s*>",source,re.I):
        raise ValueError("Missing head: "+path)
    # Preserve the existing viewport settings, removing neither zoom nor other directives.
    def viewport(m):
        tag=m.group(0)
        if 'viewport-fit' not in tag:
            tag=re.sub(r'(content=["\'])([^"\']*)(["\'])',lambda x:x[1]+x[2]+',viewport-fit=cover'+x[3],tag,count=1,flags=re.I)
        return tag
    source=re.sub(r'<meta\b[^>]*\bname=["\']viewport["\'][^>]*>', viewport,source,count=1,flags=re.I)
    # On already notch-aware screens keep their existing layout. Add a shell only
    # when the page has no existing inset handling, including live-only changes.
    if 'safe-area-inset-' not in source and 'medpyq-safe-shell' not in source:
        def shell(m):
            tag=m.group(0)
            if re.search(r'\bclass=["\']',tag):
                return re.sub(r'(\bclass=["\'])([^"\']*)',lambda x:x[1]+x[2]+' medpyq-safe-shell',tag,count=1)
            return tag[:-1]+' class="medpyq-safe-shell">'
        source=re.sub(r'<html\b[^>]*>',shell,source,count=1,flags=re.I)
    if CSS_LINK not in source:
        source=re.sub(r'</head\s*>',CSS_LINK+'\n</head>',source,count=1,flags=re.I)
    if path=="about.html" and COVERAGE_MARK not in source:
        anchor='<h1 class="page-title">About MedPYQ</h1>'
        start=source.find(anchor)
        end=source.find('</div>\n    </div>',start)
        if start<0 or end<0 or 'Welcome to MedPYQ' not in source[start:end]:
            raise ValueError("About page structure changed")
        source=source[:start]+anchor+'\n          '+ABOUT+'\n        '+source[end:]
    if path=="pro.html" and COVERAGE_MARK not in source:
        source=once(source,'MedPYQ Pro brings available previous-year questions, detailed explanations, practice tests and review tools together, so your next session starts with a clear goal.','MedPYQ Pro brings updated available papers and subject-wise PYQs for NEET PG, INI-CET, FMGE and UPSC CMS together with detailed explanations and test review.','Pro hero')
        before='<section class="panel"><h2>Make your review more useful</h2>'
        block='<section class="panel medpyq-pro-coverage" data-medpyq-pro-coverage="1"><h2>Four examinations, one Pro question bank</h2><div class="medpyq-coverage-grid"><a href="/neet-pg.html">NEET PG</a><a href="/inicet.html">INI-CET</a><a href="/fmge.html">FMGE</a><a href="/upsc-cms.html">UPSC CMS</a></div><p>Browse currently published papers, subject-wise questions, detailed explanations, timed tests, custom practice, bookmarks, active recall and performance reports as available. Combined Study is available where enabled for your account.</p><p>Check the live catalogue for the latest available papers.</p></section>'
        source=once(source,before,block+before,'Pro coverage')
    if path=="start.html":
        source=once(source,'Explore the MedPYQ app before deciding whether the available demos and Pro question-bank access suit your goals.','Explore the available demos, then discover updated NEET PG, INI-CET, FMGE and UPSC CMS papers and subject-wise question banks with MedPYQ Pro.','Start page')
    if path=="premium.html":
        source=once(source,'Unlock MedPYQ across all supported exams.','Access the updated available NEET PG, INI-CET, FMGE and UPSC CMS papers and subject-wise question banks with Pro.','Pro checkout')
    if path in EXAMS and COVERAGE_MARK not in source:
        exam=EXAMS[path]
        anchor='<h2>How to use '+exam+' PYQs on MedPYQ</h2>'
        if anchor not in source:
            raise ValueError("Exam guide heading changed: "+path)
        block='<div class="medpyq-pro-coverage" data-medpyq-pro-coverage="1"><h2>'+exam+' practice with MedPYQ Pro</h2><p>Explore the updated available '+exam+' papers, subject-wise PYQs, explanations and timed practice tests. Bookmark difficult questions and use the performance report to guide your next revision session.</p><p><a href="index.html">Browse the current catalogue</a> · <a href="pro.html">Explore Pro access</a></p></div>'
        source=once(source,anchor,block+anchor,path)
    if path=="contact.html":
        source=once(source,'We strive for 100% accuracy. If you spot a mistake in any question or explanation, please use the <strong>Report</strong> button provided directly on the question screen. Our medical team will review the flagged question and update it immediately.','If you spot a mistake in a question or explanation, use the <strong>Report</strong> button where available. Include the exam, paper, question number and what needs review. For a missing paper or access problem, email support with the exam and your registered email. Never send passwords or payment card details.','Contact FAQ')
    if path=="index.html" and 'id="admin-test-summary"' not in source:
        old='<a class="admin-tool" data-admin-tool href="combined-study.html"><i class="fas fa-layer-group" aria-hidden="true"></i><span><strong>Combined Study</strong><small>Open subject-based study and tests</small></span></a>'
        new=old+'<a class="admin-tool" data-admin-tool data-search="combined study scheduled tests upcoming test series" href="combined-tests.html"><i class="fas fa-calendar-check" aria-hidden="true"></i><span><strong>Combined Study Test Series</strong><small id="admin-test-summary" role="status" aria-live="polite">View scheduled tests</small></span></a>'
        source=once(source,old,new,'Combined Study admin tile')
    if path=="index.html" and ADMIN_SCRIPT not in source:
        source=re.sub(r'</body\s*>',ADMIN_SCRIPT+'\n</body>',source,count=1,flags=re.I)
    return source
