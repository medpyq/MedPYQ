// Interactive, local-only replicas of MedPYQ's own interface; no real study records or network calls.
const I=n=>'<i class="fas fa-'+n+'" aria-hidden="true"></i>';
const labelFor=html=>html.replace(/<[^>]+>/g,'').trim()||({'bars':'Open menu','layer-group':'Switch to deck view','bars-staggered':'Open question navigator','filter':'Open filters','circle-user':'Open account','triangle-exclamation':'Report question'}[html.match(/fa-([a-z-]+)/)?.[1]]||'Highlighted control');
const B=(label,tap=false,cls='')=>tap?'<button type="button" class="vt-control vt-tap '+cls+'" aria-label="'+labelFor(label).replaceAll('&','&amp;').replaceAll('"','&quot;')+'" data-tour-tap>'+label+'<span class="vt-tap-label">TAP</span></button>':'<span class="vt-control '+cls+'">'+label+'</span>';
const ok=t=>'<div class="vt-success">'+I('check-circle')+' '+t+'</div>';
const H=(title,right='',left='')=>'<header class="vt-header">'+(left||'<span>'+I('bars')+'</span>')+'<strong>'+title+'</strong>'+right+'</header>';
const N=(active='',target='')=>'<div class="vt-nav">'+[['Home','home'],['QBank','layer-group'],['Tests','clipboard-check'],['Analysis','chart-line']].map(([n,i])=>B(I(i)+'<small>'+n+'</small>',n===target,'vt-nav-item '+(n===active?'vt-current':''))).join('')+'</div>';
const S=(h,b,f='')=>'<div class="vt-screen">'+h+'<main class="vt-main">'+b+'</main>'+f+'</div>';
const HH=(tap=false,exam='NEET-PG')=>H('MedPYQ',B(exam+' '+I('chevron-down'),tap,'vt-select')+'<span>'+I('circle-user')+'</span>');
const hero=(exam='NEET PG')=>'<div class="vt-hero">'+I('user-doctor')+'<strong>Welcome to MedPYQ</strong><small>Your dedicated partner for mastering '+exam+'.</small>'+B('Start Practicing',false,'vt-gold')+'</div>';
const T=t=>'<div class="vt-section">'+t+'</div>';
const C=(title,body,cls='')=>'<div class="vt-card '+cls+'">'+(title?'<strong>'+title+'</strong>':'')+body+'</div>';
const two=(...items)=>'<div class="vt-two">'+items.join('')+'</div>';
const q='The human heart has how many chambers?';
const O=(selected=false,tap=false)=>'<div class="vt-options">'+['Two','Three','Four','Five'].map((o,i)=>B('<b>'+String.fromCharCode(65+i)+'</b> '+o,tap&&i===2,'vt-option '+(selected&&i===2?'vt-correct':''))).join('')+'</div>';
const E=()=>'<div class="vt-explanation"><strong>'+I('book-open')+' Explanation</strong><p>The heart has four chambers: two atria and two ventricles.</p></div>';
const daily=(selected=false,explain=false)=>C('<span class="vt-red">'+I('calendar-day')+' QUESTION OF THE DAY</span>',explain?E()+B('Back to Question'):('<p>'+q+'</p>'+O(selected,!selected)+(selected?B('View Explanation '+I('rotate'),true,'vt-primary'):'')));
const subjects=target=>'<div class="vt-subjects">'+[['Anatomy','bone'],['Physiology','heart-pulse'],['Biochemistry','dna'],['Pharmacology','pills'],['Pathology','microscope'],['Medicine','user-doctor']].map(([n,i])=>B(I(i)+'<strong>'+n+'</strong><small>Click to Practice</small>',n===target,'vt-subject')).join('')+'</div>';
const QB=(tap=false)=>'<div class="vt-toolbar"><span>SUBJECTS</span>'+B(I('bolt')+' Custom Quiz',tap,'vt-soft')+'</div>';
const VH=()=>H('Anatomy','<span>Aa</span><small class="vt-badge">12 Qs</small>');
const F=(target='',chapter='All Chapters',status='All Questions')=>'<div class="vt-filters"><span class="vt-search">'+I('search')+' Search keywords...</span>'+B(status,target==='status')+B(I('bookmark')+' Saved',target==='saved')+B('Reset Progress',false,'vt-danger')+B(chapter+' '+I('chevron-down'),target==='chapter')+B('All Exams '+I('chevron-down'))+'</div>';
const table=filtered=>'<div class="vt-table"><div><b>ID</b><b>Question</b><b>Exam &amp; AI</b></div><div><span>Q1</span><span>'+q+'</span><span>2025<br>'+I('robot')+' AI</span></div>'+(filtered?'':'<div><span>Q2</span><span>Which bone forms the upper arm?</span><span>2024<br>'+I('robot')+' AI</span></div>')+'</div>';
const floats=tap=>'<div class="vt-float"><span class="vt-round">'+I('eye')+'</span>'+B(I('layer-group'),tap,'vt-round vt-redbtn')+'</div>';
const DH=(target='')=>H('Anatomy <small>1 / 12</small>','<span>Aa</span><span>'+I('share-nodes')+'</span>'+B(I('bars-staggered'),target==='nav','vt-icon'),B(I('filter'),target==='filter','vt-icon'));
const DA=(target='',saved=false)=>'<div class="vt-deck-actions"><span class="vt-badge">Q. 1</span>'+B('‹ 1/3 ›',target==='cluster','vt-pill')+B(I('bookmark')+' '+(saved?'Saved':'Save'),target==='save','vt-mini '+(saved?'vt-correct':''))+B(I('robot')+' AI',target==='ai','vt-mini')+B(I('triangle-exclamation'),target==='report','vt-mini vt-danger')+'</div>';
const deck=(target='',selected=false,saved=false)=>C('',DA(target,saved)+'<div class="vt-tag">Cardiovascular system</div><p>'+q+'</p>'+O(selected,target==='answer')+(selected?E():''),'vt-deck');
const foot=()=>'<div class="vt-footer">'+B('Previous',false,'vt-gray')+B('Next Question',false,'vt-primary')+'</div>';
const M=(title,body)=>'<div class="vt-mini-modal"><strong>'+title+'</strong>'+body+'</div>';
const A=(instruction,html)=>({instruction,html});
const R=(instruction,html)=>({instruction,html,result:true});
export const SCENES=Object.freeze([
[
 A('Tap the exam selector at the top right.',S(HH(true),hero()+T('Select Your Target')+two(C('NEET PG','<small>Subject-wise PYQs.</small>'),C('INI-CET','<small>AIIMS aspirants.</small>')),N('Home'))),
 A('Choose an exam. Try FMGE.',S(HH(),'<div class="vt-dropdown">'+['NEET-PG','INICET','UPSC-CMS','FMGE'].map(n=>B(n,n==='FMGE','vt-listrow')).join('')+'</div>'+hero(),N('Home'))),
 R('FMGE is selected. Practice opens its QBank and Syllabus opens exam information.',S(HH(false,'FMGE'),hero('FMGE')+C('FMGE','<small>Essential question banks for IMGs.</small>'+two(B('Practice',false,'vt-primary'),B('Syllabus')))+ok('Exam switched to FMGE'),N('Home')))
],
[
 A('Tap an answer on the Question of the Day.',S(HH(),daily(),N('Home'))),
 A('Your answer is marked. Tap View Explanation.',S(HH(),daily(true),N('Home'))),
 R('The explanation appears on the reverse of the card.',S(HH(),daily(false,true)+ok('Daily question complete'),N('Home')))
],
[
 A('Tap QBank in the bottom navigation.',S(HH(),hero()+T('Select Your Target')+C('NEET PG','<small>Chapter-wise practice</small>'),N('Home','QBank'))),
 A('Choose a subject. Try Anatomy.',S(HH(),QB()+subjects('Anatomy'),N('QBank'))),
 A('The question table opens. Tap All Chapters.',S(VH(),F('chapter')+table(false)+floats(false))),
 A('Select the chapter you want to study.',S(VH(),F()+M('All Chapters',B('☐ Cardiovascular system',true,'vt-listrow')+B('☐ Upper limb',false,'vt-listrow')+B('☐ General Anatomy',false,'vt-listrow')))),
 R('Only the chosen chapter is shown. Search or filter by exam year and attempt status too.',S(VH(),F('','Cardiovascular system')+table(true)+ok('Chapter filter applied')+floats(false)))
],
[
 A('Tap the red stacked-cards button to switch to the deck.',S(VH(),F()+table(false)+floats(true))),
 A('The deck opens one question at a time. Answer C.',S(DH(),deck('answer'),foot())),
 A('Correct option and explanation appear. Tap the navigator icon.',S(DH('nav'),deck('',true),foot())),
 A('Jump directly to question 3 using the navigator.',S(DH(),M('Navigator','<div class="vt-palette">'+Array.from({length:12},(_,i)=>B(String(i+1),i===2,'vt-number '+(i===0?'vt-correct':''))).join('')+'</div>'),foot())),
 R('Question 3 opens. Previous/Next, Aa, filters and Share remain available.',S(H('Anatomy <small>3 / 12</small>','<span>Aa</span><span>'+I('share-nodes')+'</span>','<span>'+I('filter')+'</span>'),C('Q. 3','<p>Which bone forms the upper arm?</p>'+B('A  Humerus',false,'vt-option')+B('B  Femur',false,'vt-option')+B('C  Radius',false,'vt-option'))+ok('Jumped to question 3'),foot()))
],
[
 A('Tap the concept counter beside the question number.',S(DH(),deck('cluster'),foot())),
 A('The Teen Patti fanned deck appears. Tap a linked card.',S(DH(),C('Cardiovascular system','<div class="vt-fan"><span class="vt-fan-card vt-fan-left">Q1<br><small>Heart</small></span><span class="vt-fan-card vt-fan-middle">Q2<br><small>Valves</small></span>'+B('Q3<br><small>Vessels</small>',true,'vt-fan-card vt-fan-right')+'</div><div class="vt-center">Linked questions · selected exam</div>'),foot())),
 R('The linked question opens without changing the selected exam.',S(DH(),C('Q. 3   ‹ 3/3 ›','<p>Which vessels carry blood away from the heart?</p>'+B('A  Arteries',false,'vt-option')+B('B  Veins',false,'vt-option')+B('C  Capillaries',false,'vt-option'))+ok('Opened a linked question'),foot()))
],
[
 A('Tap Save on a question you want to revisit.',S(DH(),deck('save'),foot())),
 A('Saved becomes green. Tap the filter drawer to review bookmarks.',S(DH('filter'),deck('',false,true),foot())),
 A('Choose Saved to see bookmarked questions.',S(DH(),M('Filters',B('All Questions '+I('chevron-down'),false,'vt-listrow')+B('☐ Saved Questions Only',true,'vt-listrow')+T('Chapters')+B('☐ Cardiovascular system',false,'vt-listrow')+two(B('Reset All'),B('Done',false,'vt-primary'))),foot())),
 R('Your saved question is available again. The next time you enter, Continue restores your position; Start Fresh begins again.',S(DH(),deck('',false,true)+M('Resume Practice?','<p>You left off at Question 3.</p>'+two(B('Start Fresh',false,'vt-gray'),B('Continue',false,'vt-primary'))),foot()))
],
[
 A('Tap AI beside the question to copy its prompt.',S(DH(),deck('ai'),foot())),
 A('Prompt copied. In the real app, Go to ChatGPT opens ChatGPT. Try Stay Here.',S(DH(),M('Prompt Copied!','<p>Use the copied question to request another explanation.</p>'+two(B('Stay Here',true,'vt-gray'),B('Go to ChatGPT',false,'vt-green'))),foot())),
 A('Tap the red report icon to report an issue.',S(DH(),deck('report'),foot())),
 R('The report form opens. Comments can be used to discuss doubts or mnemonics. No real report was sent.',S(DH(),M('Report Issue',two(B('Wrong Answer'),B('Typo / Error'),B('Missing Img/Opt'),B('Other'))+'<span class="vt-search">Describe the issue...</span>'+two(B('Cancel'),B('Submit Report',false,'vt-redbtn')))+C('Comments','<span class="vt-search">Share a mnemonic or ask a doubt...</span>')))
],
[
 A('Tap Custom Quiz on the QBank page.',S(HH(),QB(true)+subjects(),N('QBank'))),
 A('Tap Select Mode to see the quiz choices.',S(HH(),M('Custom Quiz','<small>Select Mode</small>'+B('Unattempted Questions '+I('chevron-down'),true,'vt-listrow')+'<small>Number of Questions</small>'+B('20 Questions',false,'vt-listrow')+'<small>Select Subjects</small>'+B('☐ Medicine',false,'vt-listrow')))),
 A('Select Previously Incorrect Qs to revise your mistakes.',S(HH(),M('Select Mode',B('Unattempted Questions',false,'vt-listrow')+B('Previously Incorrect Qs',true,'vt-listrow')+B('Mixed (All Questions)',false,'vt-listrow')))),
 A('Pick a subject for the quiz. Try Medicine.',S(HH(),M('Custom Quiz','<small>Select Mode</small>'+B('Previously Incorrect Qs',false,'vt-listrow')+'<small>Number of Questions</small>'+B('20 Questions',false,'vt-listrow')+'<small>Select Subjects</small>'+B('☐ Medicine',true,'vt-listrow')+B('☐ Pathology',false,'vt-listrow')))),
 A('Choose the subject and start. The real app offers 10, 20, 40 or 100 questions.',S(HH(),M('Custom Quiz','<small>Select Mode</small>'+B('Previously Incorrect Qs',false,'vt-listrow')+'<small>Number of Questions</small>'+B('20 Questions',false,'vt-listrow')+'<small>Select Subjects</small>☑ Medicine'+B('Generate & Start Test',true,'vt-primary')))),
 R('The generated test opens with instructions and uses your selected criteria.',S(H('Custom Quiz'),C('20 questions','<p>Previously Incorrect · Medicine</p>'+B('I am ready to begin',false,'vt-gold'))+ok('Quiz generated in preview')))
],
[
 A('Tap Tests at the bottom of the app.',S(HH(),hero(),N('Home','Tests'))),
 A('Choose a full paper or the published free demo. Try Start / resume demo.',S(HH(),C('Free demo · Sample paper','<small>150 questions · 150 min</small>'+B('Start / resume demo',true,'vt-primary'))+C('FMGE · Previous-year paper','<small>Full test • Pro</small>'+B('Start Test',false,'vt-primary')),N('Tests'))),
 A('Read the instructions and tap I am ready to begin.',S(H('Mock Test','<span>Exit</span>'),C('Instructions:','<p>Choose the best answer for each question. Use the palette to navigate or mark a question for review.</p>'+B('I am ready to begin',true,'vt-gold')))),
 A('Select an option. In a timed test the answer is not revealed yet.',S(H('Mock Test','<small>02:29:41</small><span>Submit</span>'),C('Question 1','<p>'+q+'</p>'+O(false,true))+two(B('Review & Next'),B('Clear'),B('Prev'),B('Save & Next',false,'vt-primary')))),
 A('The option is selected, not graded. Tap Save & Next.',S(H('Mock Test','<small>02:29:41</small><span>Submit</span>'),C('Question 1','<p>'+q+'</p>'+B('A  Two',false,'vt-option')+B('B  Three',false,'vt-option')+B('C  Four',false,'vt-option vt-selected')+B('D  Five',false,'vt-option'))+two(B('Review & Next'),B('Clear'),B('Prev'),B('Save & Next',true,'vt-primary')))),
 R('Your answer is saved and the next question opens. Use the palette, Review & Next, Clear or Submit when finished.',S(H('Mock Test','<small>02:29:34</small><span>Submit</span>'),C('Question 2','<p>Which bone forms the upper arm?</p>'+B('A  Humerus',false,'vt-option')+B('B  Femur',false,'vt-option')+B('C  Radius',false,'vt-option')+two(B('Review & Next'),B('Save & Next',false,'vt-primary')))+ok('Answer saved · sample only')))
],
[
 A('After a test, tap Review Questions on the scorecard.',S(H('Test Result'),'<div class="vt-score"><strong>3 / 5</strong><small>Example score</small><div><span>Correct 3</span><span>Wrong 1</span><span>Skipped 1</span></div></div>'+B('Review Questions',true,'vt-primary'))),
 A('Filter the results to Incorrect questions.',S(H('Detailed Review & Explanations'),two(B('All (5)'),B('Correct (3)',false,'vt-correct'),B('Incorrect (1)',true,'vt-danger'),B('Skipped (1)'))+C('Question 1','<p>'+q+'</p>'+E()))),
 A('Review explanations. Tap Analysis in the main navigation to view your progress.',S(HH(),C('Test History Log','<p>Sample test · 3 / 5</p>')+ok('Review complete'),N('Tests','Analysis'))),
 R('Analysis shows mock accuracy, scores, subject mastery and test history.',S(HH(),T('Elite Analytics')+two(C('Overall Mock Accuracy','<div class="vt-donut"><b>60%</b></div>'),C('Recent Mock Scores','<div class="vt-bars"><i></i><i></i><i></i><i></i></div>'))+C('Medicine','<div class="vt-meter"><span></span></div><small>3 / 5 Correct</small>')+T('Test History Log')+C('Sample Test','<small>Illustrated values only</small>'),N('Analysis')))
],
[
 A('Open the menu using the hamburger icon.',S(H('MedPYQ','<span>NEET-PG</span>',B(I('bars'),true,'vt-icon')),hero(),N('Home'))),
 A('Tap Active Recall in the sidebar.',S(H('MedPYQ'),'<div class="vt-sidebar">'+C('Your account','<small>Pro membership</small>')+T('Menu')+B(I('bookmark')+' Active Recall',true,'vt-listrow')+B(I('compass')+' App walkthrough',false,'vt-listrow')+B('About Us',false,'vt-listrow')+'</div>')),
 A('Select the correct option on the recall card.',S(H('Neuro-Recall','<small>Save & Exit</small>'),two(B('Due Today (3)',false,'vt-primary'),B('Full Vault (8)'))+C('0 / 3 Synapses Fired','<p>'+q+'</p>'+O(false,true)))),
 A('The explanation appears. Grade how well you remembered the answer. Try Nailed It.',S(H('Neuro-Recall','<small>Save & Exit</small>'),C('1 / 3 Synapses Fired',E())+two(B('I Guessed',false,'vt-gold'),B('Nailed It',true,'vt-green')))),
 R('The next card appears. Review later or grade known cards for subsequent recall.',S(H('Neuro-Recall','<small>Save & Exit</small>'),ok('Recall grade recorded in preview')+C('2 / 3 Synapses Fired','<p>Which bone forms the upper arm?</p>'+B('A  Humerus',false,'vt-option')+B('B  Femur',false,'vt-option'))))
],
[
 A('Tap the profile icon to view your account.',S(H('MedPYQ',B(I('circle-user'),true,'vt-icon')),hero(),N('Home'))),
 A('Your account details and Sign Out appear. Tap Close.',S(H('MedPYQ'),M('Your registered account','<p>sample@example.test</p>'+B('Sign Out',false,'vt-primary')+B('Close',true,'vt-gray')))),
 A('Open the hamburger menu to view membership.',S(H('MedPYQ','<span>NEET-PG</span>',B(I('bars'),true,'vt-icon')),hero(),N('Home'))),
 A('The sidebar shows your current plan. Tap Upgrade to Pro.',S(H('MedPYQ'),'<div class="vt-sidebar">'+C('Your account','<small>Free Plan</small>'+B('Upgrade to Pro',true,'vt-gold'))+T('Menu')+B('Active Recall',false,'vt-listrow')+B('App walkthrough',false,'vt-listrow')+'</div>')),
 R('The membership screen shows plans. This walkthrough does not purchase or change access.',S(H('MedPYQ Pro'),C('Unlock Pro','<small>Full QBank · Test series · Active Recall</small>'+two(B('1 Month'),B('3 Months'))+B('Continue to payment',false,'vt-primary'))+ok('Walkthrough complete')))
]
]);
export function getScene(index,stage){return SCENES[index]?.[stage]||null;}
