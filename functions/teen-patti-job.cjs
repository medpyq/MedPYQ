'use strict';
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {getApp,initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {targetConfig}=require('./profs-target.cjs');
const {build}=require('./teen-patti-core.cjs');
const {EXAMS,inputSignature,shouldRebuild}=require('./teen-patti-refresh-policy.cjs');
let sourceApp,targetApp;
const scopedAuth={uid:'medpyq_concept_service',token:{teenPattiService:true}};
const read=async(db,path)=>(await db.ref(path).get()).val()||{};
function makeRefreshTeenPatti(runtime){
 return onSchedule({schedule:'0 4 * * *',timeZone:'Asia/Kolkata',region:'us-central1',memory:'1GiB',timeoutSeconds:540,maxInstances:1,serviceAccount:runtime},async()=>{
  sourceApp ||= initializeApp({...getApp().options,databaseAuthVariableOverride:scopedAuth},'teen-patti-source');
  const db=getDatabase(sourceApp);
  targetApp ||= initializeApp({...targetConfig(),databaseAuthVariableOverride:scopedAuth},'teen-patti-target');
  const target=getDatabase(targetApp);
  const [revisionPairs,meta,pe,fe,review,previous]=await Promise.all([
   Promise.all(EXAMS.map(async exam=>[exam,await read(db,'question_banks/'+exam+'/__content_revision')])),
   read(target,'bank_meta').catch(()=>null),read(db,'question_edits'),read(target,'question_edits'),read(db,'teen_patti_reviews'),
   read(db,'teen_patti_registry/refreshState').catch(()=>null)
  ]);
  const revisions=Object.fromEntries(revisionPairs);
  // The correction index duplicates subject content; exclude it from the signature and concept engine.
  const {__exam_lookup:ignored,...nativeEdits}=pe;
  const signature=inputSignature(revisions,meta,nativeEdits,fe,review);
  if(!shouldRebuild({revisions,meta,previous,signature})){console.log('Teen Patti inputs unchanged; skipped full source-bank download.');return;}
  const [pg,prof]=await Promise.all([read(db,'question_banks'),read(target,'question_banks')]);
  if(!Object.keys(pg).length||!Object.keys(prof).length)throw Error('A source bank is empty; existing generated links kept.');
  const result=build(pg,prof,nativeEdits,fe,review),version=Date.now();
  if(!result.stats.records)throw Error('No recognizable records; existing generated links kept.');
  const subjects=Object.fromEntries(Object.entries(result.projections).map(([s,p])=>[s,{version,clusters:Object.fromEntries(Object.entries(p.clusters).map(([k,c])=>[k,{slug:k,title:c.title,qids:c.members.map(m=>m.ref)}]))}]));
  // No manual links, source question banks, student records, or permission nodes touched.
  // Two projects cannot participate in one transaction. Each publication is atomic;
  // an interrupted run is repaired by the next scheduled/manual job.
  await target.ref('teen_patti_auto').set({version,subjects:result.projections,cards_pg:result.pgCards,cards_prof:result.profCards});
  await db.ref().update({'teen_patti_auto':{version,subjects},'teen_patti_registry':{version,stats:result.stats,questions:result.reviewRows,refreshState:{schema:1,signature,lastFullAt:version}}});
  console.log('Teen Patti automatic match:',JSON.stringify(result.stats));
 });
}
module.exports={makeRefreshTeenPatti};
