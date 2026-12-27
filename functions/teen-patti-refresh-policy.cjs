'use strict';
const {createHash}=require('node:crypto');
const DAY=86400000,MAX_RECONCILIATION=7*DAY;
const EXAMS=['fmge','neet-pg','inicet','upsc-cms'];
const canonical=value=>value&&typeof value==='object'?(Array.isArray(value)?value.map(canonical):Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]))):value;
function inputSignature(revisions,meta,pgEdits,profEdits,reviews){
 return createHash('sha256').update(JSON.stringify(canonical({revisions,meta,pgEdits,profEdits,reviews}))).digest('hex');
}
function shouldRebuild({revisions,meta,previous,signature,now=Date.now()}){
 // A legacy or out-of-band installation without complete revision markers must keep the original daily scan.
 if(!EXAMS.every(exam=>Number.isFinite(revisions?.[exam])&&revisions[exam]>0)||!meta||!Object.keys(meta).length)return true;
 if(!previous||previous.schema!==1||previous.signature!==signature||!Number.isFinite(previous.lastFullAt)||previous.lastFullAt>now)return true;
 return now-previous.lastFullAt>=MAX_RECONCILIATION;
}
module.exports={EXAMS,MAX_RECONCILIATION,inputSignature,shouldRebuild};
