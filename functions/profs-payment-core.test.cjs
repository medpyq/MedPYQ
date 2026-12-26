'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const {planFor,verifyHmac,checkCaptured,nextExpiry,applyPayment,nativeUser}=require('./profs-payment-core.cjs');
const orderId='order_Test123',paymentId='pay_Test123',record={orderId,planId:'in_1m',...planFor('in_1m')};
const order={id:orderId,status:'paid',amount:12900,amount_paid:12900,currency:'INR'};
const payment={id:paymentId,order_id:orderId,status:'captured',amount:12900,currency:'INR',amount_refunded:0};
test('six exact native prices and durations; rejects unknown plans',()=>{
 assert.deepEqual(['in_1m','in_3m','in_1y','gl_1m','gl_3m','gl_1y'].map(k=>[planFor(k).amount,planFor(k).currency,planFor(k).months]),[[12900,'INR',1],[29900,'INR',3],[69900,'INR',12],[400,'USD',1],[900,'USD',3],[1900,'USD',12]]);
 assert.equal(planFor('__proto__'),null);
});
test('checkout signature and raw webhook signature verify; altered content denied',()=>{
 const msg=orderId+'|'+paymentId,secret='test-secret',sig=createHmac('sha256',secret).update(msg).digest('hex');
 assert.equal(verifyHmac(msg,sig,secret),true);
 assert.equal(verifyHmac(msg+'x',sig,secret),false);
 assert.equal(verifyHmac(msg,'fake',secret),false);
 const raw=Buffer.from('{"event":"payment.captured"}'),hs=createHmac('sha256',secret).update(raw).digest('hex');
 assert.equal(verifyHmac(raw,hs,secret),true);
 assert.equal(verifyHmac(Buffer.from('{"event": "payment.captured"}'),hs,secret),false);
});
test('only captured fully paid correct order/currency/amount with no refund',()=>{
 assert.equal(checkCaptured(record,order,payment,paymentId),true);
 for(const patch of [{status:'authorized'},{amount:1},{currency:'USD'},{amount_refunded:1},{order_id:'order_Other'},{id:'pay_Other'}])assert.equal(checkCaptured(record,order,{...payment,...patch},paymentId),false);
 assert.equal(checkCaptured(record,{...order,status:'created'},payment,paymentId),false);
 assert.equal(checkCaptured(record,{...order,amount_paid:1},payment,paymentId),false);
});
test('renewal stacks calendar months and clamps leap/year-end correctly',()=>{
 const now=Date.parse('2026-01-31T15:00:00Z');
 assert.equal(nextExpiry(null,1,now),'2026-02-28');
 assert.equal(nextExpiry('2028-01-31',1,now),'2028-02-29');
 assert.equal(nextExpiry('2026-12-31',3,now),'2027-03-31');
 assert.equal(nextExpiry('2025-12-31',1,now),'2026-02-28');
});
test('one transaction preserves profile, stores legacy subscription fields and blocks duplicate extension',()=>{
 const now=Date.parse('2026-01-31T10:00:00Z'),old={profile:{name:'Student'},bookmarks:{A1:true},subscription:{status:'active',validUntil:'2026-03-31'}};
 const next=applyPayment(old,record,paymentId,now);
 assert.equal(next.subscription.validUntil,'2026-04-30');
 assert.equal(next.subscription.validUntilMs,Date.parse('2026-05-01T00:00:00Z'));
 assert.deepEqual(next.profile,old.profile);assert.deepEqual(next.bookmarks,old.bookmarks);
 assert.equal(next.profs_verified_payments[orderId].paymentId,paymentId);
 assert.equal(applyPayment(next,record,paymentId,now+10000),next);
 // A subsequent administrative subscription edit cannot erase the separate order receipt.
 const edited={...next,subscription:{status:'inactive'}};
 assert.equal(applyPayment(edited,record,paymentId,now+10000),edited);
});
test('block unauthenticated and cross-project read-only bridge identities from payments',()=>{
 assert.equal(nativeUser(null),false);
 assert.equal(nativeUser({uid:'medpyq_bridge_abc',token:{}}),false);
 assert.equal(nativeUser({uid:'normal',token:{medpyqBridge:true}}),false);
 assert.equal(nativeUser({uid:'native',token:{email:'normal@example.com'}}),true);
});
test('only a verified target-project native ID token identity is accepted by shared backend',()=>{
 const {verifiedProfsIdentity:check}=require('./profs-payment-core.cjs');
 const verifiedProfsIdentity=token=>check(token,'mbbs-profs-prep48c');
 const token={uid:'profsNative',aud:'mbbs-profs-prep48c',iss:'https://securetoken.google.com/mbbs-profs-prep48c',email:'student@example.com'};
 assert.equal(verifiedProfsIdentity(token).uid,'profsNative');
 assert.equal(verifiedProfsIdentity({...token,aud:'medpyq-elearning'}),null);
 assert.equal(verifiedProfsIdentity({...token,iss:'https://securetoken.google.com/medpyq-elearning'}),null);
 assert.equal(verifiedProfsIdentity({...token,uid:'medpyq_bridge_payment_service'}),null);
 assert.equal(verifiedProfsIdentity({...token,uid:'bad/path'}),null);
 assert.equal(verifiedProfsIdentity({...token,medpyqBridge:true}),null);
});
