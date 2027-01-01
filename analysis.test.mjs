import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,SUBJECTS,nextAttempt,nextDay,activity,dayKey,recurringConcepts,topicGroups,unitGroups,targetPace,testMetrics,reviewDrill,weeklyAccuracy,subjectEvidence} from './analysis-core.mjs';
import {trackAnswer,trackRecall,makeTestTracking,summarizeTest} from './analysis-tracking.mjs';
const now=Date.parse('2026-12-29T08:00:00Z'),row=(uid,paper='2025')=>({uid,q:uid,key:uid,year_paper:paper});
const idx=rows=>({version:1,builtAt:now,count:rows.length,entries:rows});
test('deduplicates across subject tags, preserves read and left, does not fake coverage',()=>{
 const index=Object.fromEntries(SUBJECTS.map(s=>[s,idx([])]));index.anatomy=idx([row('N1'),row('N2')]);index.medicine=idx([row('N1'),row('N3')]);
 const solved={anatomy:{N1:{correct:false,timestamp:now-10},N2:{state:'read',timestamp:now}},medicine:{N1:{correct:true,timestamp:now},N3:{state:'left'}}};
 const m=summarize({exam:'neet-pg',solved,index,now});assert.equal(m.total,3);assert.equal(m.covered,1);assert.equal(m.attempted,1);assert.equal(m.correct,1);assert.equal(m.read,1);assert.equal(m.left,1);assert.equal(m.coverage,33);
 assert.equal(summarize({exam:'neet-pg',solved,index:null,now}).coverage,null);
});
test('empty data and partial indexes stay unavailable not false zero coverage',()=>{
 const m=summarize({exam:'fmge',solved:null,index:null,bookmarks:null,now});assert.equal(m.accuracy,null);assert.equal(m.total,null);assert.equal(m.attempted,0);
});
test('first/repeat tracking, mistake streak and forgetting',()=>{let r=nextAttempt(null,false,now);r=nextAttempt(r,false,now+1);assert.equal(r.wrongStreak,2);r=nextAttempt(r,true,now+2);assert.equal(r.firstCorrect,false);assert.equal(r.everCorrect,true);r=nextAttempt(r,false,now+3);assert.equal(r.lastCorrect,false);assert.equal(r.attempts,4);});
test('IST activity, reports and goals',()=>{const d=dayKey(now),daily={[d]:nextDay(nextDay(null,'answer',true),'recall',false)};const a=activity(daily,[],now);assert.equal(a.today.attempts,1);assert.equal(a.today.recalls,1);assert.equal(a.streak,1);assert.equal(targetPace('2027-01-08',100,50,now).pace,5);assert.equal(targetPace('2027-01-08',null,0,now),null);});
test('recurrence counts real paper labels, normalizes ids, deduplicates and scopes drill to selected exam',()=>{const r=recurringConcepts({a:{title:'Example concept',qids:['n1','N1','F1','unknown']}},{'neet-pg':[row('N1','2024')],fmge:[row('F1','2025')]},'neet-pg',new Map([['N1',{correct:false}]]));assert.equal(r[0].papers,2);assert.deepEqual(r[0].ids,['N1']);assert.equal(r[0].wrong,1);assert.equal(recurringConcepts({a:{title:'Only one paper',qids:['N1','N1']}},{'neet-pg':[row('N1','2024')]},'neet-pg',new Map()).length,0);});
test('topic and unit mapping, multi-tag counted once per unit',()=>{const catalog=[{unit:'Unit',chapters:['A','B']}],records=new Map([['N1',{correct:true}]]),groups=topicGroups([{...row('N1'),subject:['A','B']}],records,catalog);assert.equal(groups.length,2);const units=unitGroups(groups,catalog,records);assert.equal(units[0].total,1);assert.equal(units[0].correct,1);});
test('tracked writes only private valid paths',async()=>{const paths=[],transaction=async(path,fn)=>{paths.push(path);assert.ok(fn(null));};await trackAnswer({uid:'student',exam:'neet-pg',subject:'anatomy',id:'N1',correct:true,transaction,now});await trackRecall({uid:'student',exam:'neet-pg',grade:2,transaction,now});await trackAnswer({uid:'bad/path',exam:'neet-pg',subject:'anatomy',id:'N1',correct:true,transaction});assert.equal(paths.length,3);assert.ok(paths.every(p=>p.startsWith('users/student/preferences/analysisTracking/neet-pg/')));});
test('visible test tracking stops on hide and excludes unviewed time; answer changes and subject groups',()=>{const t=makeTestTracking();t.start(0,true,1000);t.selected(0,'B',null);t.selected(0,'A','B');t.stop(2000);t.start(1,false,9000);t.stop(12000);const report=summarizeTest([{bankSubject:'anatomy',ans_key:'A'},{ans_key:'B'}],{0:{ans:'A'},1:{ans:null}},t.snapshot(12000),x=>x);assert.equal(report.visibleMs,1000);assert.equal(report.wrongToCorrect,1);assert.equal(report.subjects.anatomy.correct,1);assert.equal(report.subjects.unmapped.skipped,1);});
test('test metrics normalize scores and drill rejects invalid keys',()=>{const m=testMetrics([{correct:1,wrong:1,score:3,maxScore:8},{correct:2,wrong:0,score:8,maxScore:8}]);assert.equal(m.accuracy,75);assert.equal(m.best,100);assert.equal(m.recent,38);assert.equal(reviewDrill('neet-pg','anatomy',['bad/path']),null);assert.deepEqual(reviewDrill('neet-pg','anatomy',['N1','N1']).ids,['N1']);});

test('dashboard renders six tabs and selected view controls under simulated DOM',async()=>{
 const {mountAnalysis}=await import('./analysis-dashboard.mjs');
 const appended=[],history={innerHTML:'',append(x){appended.push(x);}};
 const container={innerHTML:'',querySelector(sel){return sel==='#an-history'?history:null;},contains(){return true;}};
 const index=Object.fromEntries(SUBJECTS.map(s=>[s,idx([])]));
 index.anatomy=idx([row('N1')]);
 const calls=[];
 mountAnalysis({container,uid:'u',exam:'neet-pg',solved:{anatomy:{N1:{correct:false,timestamp:now}}},index,bookmarks:{},tracking:{},history:[{title:'Example',correct:1,wrong:1,score:3,maxScore:8,timestamp:now}],preferences:{},current:()=>true,pro:true,historyCard:r=>r,read:async()=>null,write:async()=>{},openRecall:()=>{},openSubject:(...a)=>calls.push(a),openQuiz:()=>{},compareExams:async()=>[]});
 function click(label){const m=[...container.innerHTML.matchAll(/<button[^>]*data-action="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)].find(x=>x[2].replace(/<[^>]*>/g,'').trim()===label);assert.ok(m,label);container.onclick({target:{closest:()=>({dataset:{action:m[1]}})}});}
 for(const [tab,heading] of [['Overview','Recommended next steps'],['Subjects','Chapter / topic detail'],['Tests','Test history'],['Revision','Mistake patterns'],['High Yield','Recurring PYQ concepts'],['Activity','Study activity']]){click(tab);assert.ok(container.innerHTML.includes(heading),tab);}
 click('Subjects');assert.ok(container.innerHTML.includes('an-sort-popover'));click('Subject name');assert.match(container.innerHTML,/Sort subjects: Subject name/);click('Incorrect');click('Open incorrect');assert.deepEqual(calls.at(-1),['anatomy','incorrect',false]);assert.ok(appended.length);
});


test('weekly trend does not invent accuracy or compare small samples',()=>{
 const rows=Array.from({length:42},(_,i)=>({day:new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10),attempts:i>=28?2:0,correct:i>=35?2:i>=28?1:0}));
 const t=weeklyAccuracy(rows);assert.equal(t.series.length,6);assert.equal(t.series[0].accuracy,null);assert.equal(t.change,50);assert.equal(t.series.at(-1).attempts,14);
 assert.equal(weeklyAccuracy(rows.map((v,i)=>i>=35?{...v,attempts:1,correct:1}:v)).change,null);
 assert.equal(weeklyAccuracy([]).change,null);
});
test('subject evidence labels use actual saved attempt counts, not estimated mastery',()=>{
 assert.equal(subjectEvidence({attempted:0,accuracy:null}).label,'Not attempted');
 assert.equal(subjectEvidence({attempted:5,accuracy:100}).label,'Limited data');
 assert.equal(subjectEvidence({attempted:20,accuracy:50}).tone,'review');
 assert.equal(subjectEvidence({attempted:20,accuracy:70}).tone,'developing');
 assert.equal(subjectEvidence({attempted:20,accuracy:90}).tone,'strong');
});
