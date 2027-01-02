// A navigation shortcut only; the destination still authorizes every request.
export function createLogoTapSequence({required=5,windowMs=3000}={}){
 let first=null,count=0;
 function reset(){first=null;count=0;}
 return {reset,tap(now){
  if(!Number.isFinite(now)){reset();return false;}
  if(first===null||now<first||now-first>windowMs){first=now;count=1;}else count++;
  if(count<required)return false;
  reset();return true;
 }};
}
export function canOpenScheduledTests(membership,now=Date.now()){
 return membership?.admin===true||(membership?.plus===true&&membership.grant?.enabled===true&&Number.isFinite(membership.grant.expiresAt)&&membership.grant.expiresAt>now);
}
