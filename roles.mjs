// Verified administrators edit shared data; complimentary Plus provides study access only.
export const ADMIN_EMAILS=['educateindiainstitute@gmail.com','pankajkumarmahto1009@gmail.com'];
export function isAdminUser(user){return !!user?.emailVerified&&ADMIN_EMAILS.includes(user.email);}
// The third native Profs administrator has study privileges only on MedPYQ.
export const SHARED_ADMIN_EMAIL='pankajmahto109@gmail.com';
export function isSharedStudyAdmin(user){return !!user?.emailVerified&&user.email?.trim().toLowerCase()===SHARED_ADMIN_EMAIL;}
export function plusEmailKey(email){
 const normalized=String(email||'').trim().toLowerCase();
 // Match the RTDB Rules string transformation exactly, with no ambiguous percent escape.
 if(!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z0-9-]+$/.test(normalized)||normalized.length>254)throw Error('Enter a valid email address.');
 return normalized.replace(/\./g,'%2E');
}
export function hasPlusGrant(user,grant,now=Date.now()){
 return !!(user?.emailVerified&&typeof user.email==='string'&&grant?.enabled===true&&grant.email===user.email.trim().toLowerCase()&&typeof grant.expiresAt==='number'&&grant.expiresAt>now);
}
export async function loadPlusGrant(user,read){
 if(!user?.emailVerified||!user.email)return null;
 if(isSharedStudyAdmin(user))return {enabled:true,email:SHARED_ADMIN_EMAIL,name:'Shared study',expiresAt:4102444800000};
 try{const grant=await read(plusEmailKey(user.email));return hasPlusGrant(user,grant)?grant:null;}catch{return null;}
}
export async function readPlusGrant(user,read){return !!await loadPlusGrant(user,read);}
export function paidAccess(data,now=Date.now()){
 const expiry=data?.planExpiry;
 if(data?.accessLevel==='pro'&&typeof expiry==='number'&&expiry>now)return {active:true,expiry};
 return {active:false,expiry:null};
}
export async function studyMembership(user,read){
 if(isAdminUser(user))return {admin:true,pro:true,paid:true,plus:false,expiry:null,grant:null};
 if(!user)return {admin:false,pro:false,paid:false,plus:false,expiry:null,grant:null};
 const [level,expiry,grant]=await Promise.all([
  read('users/'+user.uid+'/accessLevel'),read('users/'+user.uid+'/planExpiry'),
  loadPlusGrant(user,key=>read('plus_members/'+key))
 ]);
 const paid=paidAccess({accessLevel:level,planExpiry:expiry});
 return {admin:false,pro:paid.active||!!grant,paid:paid.active,plus:!!grant,expiry:paid.expiry,grant};
}
export function advancedStudyAllowed({admin=false,pro=false,plus=false}={}){
 return admin===true||(pro===true&&plus===true);
}
