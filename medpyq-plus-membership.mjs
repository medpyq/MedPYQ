// Display and administrator date helpers only. Access checks remain in roles.mjs and Firebase rules.
const IST_OFFSET=19800000,DAY=86400000;
export function istInput(ms){
 return Number.isFinite(ms)?new Date(ms+IST_OFFSET).toISOString().slice(0,16):'';
}
export function parseIstInput(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))return NaN;
 const ms=Date.parse(value+'+05:30');
 return Number.isFinite(ms)&&istInput(ms)===value?ms+59999:NaN;
}
export function formatPlusExpiry(ms){
 if(!Number.isFinite(ms))return 'Unknown expiry';
 return new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(ms)+' IST';
}
export function grantState(grant,now=Date.now()){
 if(!grant?.enabled)return 'revoked';
 if(!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now)return 'expired';
 return grant.expiresAt-now<=7*DAY?'expiring':'active';
}
export function extendPlus(grant,amount,unit,now=Date.now()){
 if(!Number.isInteger(amount)||amount<=0||!['days','months'].includes(unit))throw Error('Invalid extension.');
 let base=grant?.enabled&&Number.isFinite(grant.expiresAt)&&grant.expiresAt>now?grant.expiresAt:now;
 if(unit==='days')return base+amount*DAY;
 const d=new Date(base+IST_OFFSET),day=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+amount);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(day,last));return d.getTime()-IST_OFFSET;
}
export function membershipPresentation(membership,now=Date.now()){
 if(!membership)return {label:'Checking membership…',detail:'Verifying your access.',actions:[],tier:'pending'};
 if(membership.admin)return {label:'Administrator',detail:'Lifetime access',actions:[['combined-study.html','Open Combined Study']],tier:'admin'};
 if(membership.plus&&membership.grant?.expiresAt>now)return {label:'MedPYQ Plus',detail:'Valid until '+formatPlusExpiry(membership.grant.expiresAt),actions:[['combined-study.html','Open Plus study'],...(membership.paid&&membership.expiry>now?[['premium.html','Manage separate Pro subscription']]:[])],tier:'plus'};
 if(membership.paid&&membership.expiry>now)return {label:'MedPYQ Pro',detail:'Valid until '+formatPlusExpiry(membership.expiry),actions:[['premium.html','Manage Pro subscription']],tier:'pro'};
 return {label:'Free membership',detail:'Explore free features.',actions:[['premium.html','View Pro plans']],tier:'free'};
}
