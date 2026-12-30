'use strict';
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret,defineString}=require('firebase-functions/params');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {getMessaging}=require('firebase-admin/messaging');
const {ADMIN_EMAILS,isPaymentAdmin}=require('./payment-core.cjs');
const {validate,verifySignature,recommendations}=require('./marketing-report-core.cjs');
const {checkAttestation}=require('./app-check-policy.cjs');
const signingKey=defineSecret('MARKETING_REPORT_SIGNING_KEY');
const gaProperty=defineString('MARKETING_GA_PROPERTY_ID',{default:'',description:'Optional numeric GA4 property ID (not G- measurement ID)'});
const base={region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:60};
const root=()=>getDatabase().ref('marketing_reports');
async function analytics(period){
 const property=gaProperty.value();
 if(!/^\d{5,20}$/.test(property))return {status:'not_configured',rows:[]};
 try{
  const {GoogleAuth}=require('google-auth-library');
  const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/analytics.readonly']});
  const client=await auth.getClient();
  const result=await client.request({url:'https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',method:'POST',timeout:15000,data:{
   dateRanges:[{startDate:period.start,endDate:period.end}],
   dimensions:[{name:'sessionSource'},{name:'eventName'}],metrics:[{name:'eventCount'}],
   dimensionFilter:{andGroup:{expressions:[
    {filter:{fieldName:'sessionCampaignName',stringFilter:{matchType:'EXACT',value:'pyq_challenge'}}},
    {filter:{fieldName:'eventName',inListFilter:{values:['pyq_challenge_view','pyq_challenge_submit','pyq_pro_open','sign_up']}}}
   ]}},limit:100}});
  const rows=(result.data?.rows||[]).map(r=>({source:r.dimensionValues?.[0]?.value,event:r.dimensionValues?.[1]?.value,count:Number(r.metricValues?.[0]?.value)}))
   .filter(r=>['instagram','youtube','telegram','facebook'].includes(r.source)&&['pyq_challenge_view','pyq_challenge_submit','pyq_pro_open','sign_up'].includes(r.event)&&Number.isSafeInteger(r.count)&&r.count>=0);
  return {status:'available',rows};
 }catch{return {status:'unavailable',rows:[]};}
}
async function push(remaining){
 const db=getDatabase();
 const tokens=(await Promise.all(ADMIN_EMAILS.map(async email=>{
  try{const u=await getAuth().getUserByEmail(email);if(!u.emailVerified||u.disabled)return null;const t=(await db.ref('users/'+u.uid+'/fcmToken').get()).val();return typeof t==='string'&&t?t:null;}catch{return null;}
 }))).filter(Boolean);
 if(tokens.length)try{await getMessaging().sendEachForMulticast({tokens:[...new Set(tokens)],data:{title:'MedPYQ Marketing Centre',body:remaining<=10?'Your campaign report is ready. Review and refill approved questions.':'Your 28-day campaign report is ready.',url:'admin-marketing.html'}});}catch{}
}
exports.ingestMarketingReport=onRequest({...base,secrets:[signingKey]},async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).send('Method not allowed');
 if(!verifySignature(req.rawBody,req.get('x-report-timestamp'),req.get('x-report-signature'),signingKey.value()))return res.status(401).send('Unauthorized');
 let body;try{body=validate(JSON.parse(req.rawBody.toString('utf8')));}catch{return res.status(400).send('Invalid report');}
 const ref=root().child(body.period.start);
 if(body.check)return res.json({exists:(await ref.get()).exists()});
 if((await ref.get()).exists())return res.json({exists:true});
 const report={...body,createdAt:Date.now(),analytics:await analytics(body.period),recommendations:recommendations(body)};
 const tx=await ref.transaction(current=>current===null?report:undefined);
 if(tx.committed)await push(report.remaining);
 return res.json({exists:true});
});
exports.getMarketingReports=onCall({...base,timeoutSeconds:20},async request=>{
 checkAttestation(request);
 if(!isPaymentAdmin(request.auth))throw new HttpsError('permission-denied','Administrator access required.');
 const snap=await root().orderByKey().limitToLast(12).get();
 return {reports:Object.values(snap.val()||{}).sort((a,b)=>b.period.start.localeCompare(a.period.start))};
});
