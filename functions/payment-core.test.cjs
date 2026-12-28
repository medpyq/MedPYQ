const test=require('node:test'),assert=require('node:assert/strict'),{createHmac}=require('node:crypto');
const {planFor,verifyHmac,checkCaptured,applyPayment,isPaymentAdmin,pendingRequest,customerDetails,lockReview,rejectReview,completeReview,releaseReview,orderMatchesRequest}=require('./payment-core.cjs');
const record={...planFor('in_1m'),planId:'in_1m',orderId:'order_abc',uid:'u'};
const order={id:'order_abc',status:'paid',amount:9900,amount_paid:9900,currency:'INR'};
const payment={id:'pay_abc',order_id:'order_abc',status:'captured',amount:9900,currency:'INR',amount_refunded:0};
test('server plan prices and currencies fixed',()=>{assert.deepEqual(['in_1m','in_3m','in_6m','in_1y','in_2y','in_3y'].map(k=>[planFor(k).amount,planFor(k).months]),[[9900,1],[24900,3],[39900,6],[59900,12],[99900,24],[129900,36]]);assert.equal(planFor('gl_3m').amount,129);assert.equal(planFor('fake'),null);assert.equal(planFor('__proto__'),null);});
test('only valid order-bound HMAC accepted',()=>{const h=createHmac('sha256','test-only').update('order_abc|pay_abc').digest('hex');assert.ok(verifyHmac('order_abc|pay_abc',h,'test-only'));assert.equal(verifyHmac('order_bad|pay_abc',h,'test-only'),false);assert.equal(verifyHmac('order_abc|pay_abc','x','test-only'),false);});
test('requires paid order, captured exact payment, matching currency, no refund',()=>{assert.ok(checkCaptured(record,order,payment));for(const diff of [{status:'authorized'},{currency:'USD'},{amount:1},{order_id:'order_other'},{amount_refunded:1}])assert.equal(checkCaptured(record,order,{...payment,...diff}),false);assert.equal(checkCaptured(record,{...order,status:'attempted'},payment),false);});
test('admin-approved payment stacks once and preserves progress and actual entitlement fields',()=>{const now=1000,old={planExpiry:2000,solved:{key:true}};const activated=applyPayment(old,record,'pay_abc',now);assert.equal(activated.planExpiry,2000+30*86400000);assert.equal(activated.accessLevel,'pro');assert.deepEqual(activated.solved,old.solved);assert.deepEqual(applyPayment(activated,record,'pay_abc',now+10),activated);});

test('verified capture creates pending record only; only actual verified admins can review',()=>{const pending=pendingRequest(record,'pay_abc',1000);assert.equal(pending.status,'pending');assert.equal(pending.paymentId,'pay_abc');assert.ok(!('accessLevel' in pending));assert.equal(isPaymentAdmin({token:{email:'educateindiainstitute@gmail.com',email_verified:true}}),true);assert.equal(isPaymentAdmin({token:{email:'educateindiainstitute@gmail.com',email_verified:false}}),false);assert.equal(isPaymentAdmin({token:{email:'pankajmahto109@gmail.com',email_verified:true}}),false);});

test('customer fields are restored without allowing a submitted price or account to overwrite the order',()=>{
 const details=customerDetails({fullName:' Example Person ',city:'Example City',phone:'+91 9999900000',country:'India',uid:'other',amount:1});
 assert.deepEqual(details,{fullName:'Example Person',city:'Example City',phone:'+91 9999900000',country:'India'});
 assert.throws(()=>customerDetails({...details,phone:'abc'}));
 const p=pendingRequest({...record,customer:details},'pay_abc',1000,{contact:'+919999900000'});
 assert.equal(p.amount,9900);assert.equal(p.uid,'u');assert.equal(p.customer.fullName,'Example Person');assert.equal(p.customer.paymentContact,'+919999900000');assert.equal(customerDetails(undefined),null);
});
test('cold cache does not abort reviews and only the winning operation can complete',()=>{
 assert.equal(lockReview(null,'admin','op',1000),null);
 assert.equal(rejectReview(null,'admin','op',1000),null);
 const p={status:'pending',uid:'u'};
 const locked=lockReview(p,'admin','op',1000);
 assert.equal(locked.status,'processing');assert.equal(lockReview(locked,'another','op2',1001),locked);
 assert.equal(completeReview(locked,'another','op2',9999,1001,'u'),locked);
 const approved=completeReview(locked,'admin','op',9999,1001,'u');
 assert.equal(approved.status,'approved');assert.equal(approved.accessUntil,9999);
 assert.equal(lockReview(approved,'admin','op3',300000),approved);
 assert.equal(releaseReview(locked,'op','Check capture').status,'pending');
 assert.equal(rejectReview(p,'admin','op',1000).status,'rejected');
});
test('missing queue UID can be recovered only from an exact original order match',()=>{
 const original={...record,email:'example@example.com'},p=pendingRequest(original,'pay_abc',1000);
 delete p.uid;
 assert.ok(orderMatchesRequest(original,p));
 assert.equal(orderMatchesRequest(original,{...p,uid:'other'}),false);
 assert.equal(orderMatchesRequest(original,{...p,email:'other@example.com'}),false);
 assert.equal(orderMatchesRequest(original,{...p,amount:1}),false);
 const locked=lockReview(p,'admin','op',1000);
 assert.equal(completeReview(locked,'admin','op',9999,1001,original.uid).uid,'u');
});


test('verified payment queue retains registered identity separately from checkout details',()=>{
 const record={uid:'account-123',email:'member@example.com',accountName:'Registered Name',customer:{fullName:'Checkout Name',city:'Deoghar',country:'India',phone:'1234567890'},orderId:'order_test',planId:'month',name:'Pro',amount:9900,currency:'INR',months:1,createdAt:1};
 const item=pendingRequest(record,'pay_test',2,{contact:'1234567890'});
 assert.equal(item.uid,'account-123');assert.equal(item.email,'member@example.com');assert.equal(item.accountName,'Registered Name');assert.equal(item.customer.fullName,'Checkout Name');assert.ok(!('password' in item));
});

test('a previously created order retains its old price',()=>{const previous={...record,amount:2900};assert.ok(checkCaptured(previous,{...order,amount:2900,amount_paid:2900},{...payment,amount:2900}));assert.equal(checkCaptured(previous,order,payment),false);});
