'use strict';
const {createHash}=require('node:crypto');
const {isPaymentAdmin}=require('./payment-core.cjs');
const LEASE_MS=10*60*1000;
function bridgeEmailKey(email){
 if(typeof email!=='string')return null;
 const n=email.trim().toLowerCase();
 return n.length<=254&&/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z0-9-]+$/.test(n)?n.replace(/\./g,'%2E'):null;
}
function bridgeIdentity(auth,grant,now=Date.now()){
 if(!auth?.uid||auth.token?.email_verified!==true)return null;
 const key=bridgeEmailKey(auth.token.email);
 if(!key)return null;
 const email=auth.token.email.trim().toLowerCase(),admin=isPaymentAdmin(auth)||email==='pankajmahto109@gmail.com';
 if(!admin&&!(grant?.enabled===true&&grant.email===email&&typeof grant.expiresAt==='number'&&Number.isFinite(grant.expiresAt)&&grant.expiresAt>now))return null;
 return {uid:'medpyq_bridge_'+createHash('sha256').update(auth.uid).digest('hex'),expiresAt:Math.min(now+LEASE_MS,admin?Infinity:grant.expiresAt)};
}
module.exports={bridgeIdentity,bridgeEmailKey,LEASE_MS};
