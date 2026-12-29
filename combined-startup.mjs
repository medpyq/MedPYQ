// Bounded async verification. Never convert a timeout into authorization.
export async function withDeadline(promise,ms=12000,label='Request'){
 let timer;
 try{return await Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' timed out.')),ms);})]);}
 finally{clearTimeout(timer);}
}
export async function checkStudyAccess(user,{isAdmin,loadGrant,timeoutMs=12000}){
 if(!user)return {allowed:false,admin:false,grant:null};
 if(isAdmin(user))return {allowed:true,admin:true,grant:null};
 const grant=await withDeadline(loadGrant(user),timeoutMs,'Plus membership verification');
 return {allowed:!!grant,admin:false,grant};
}
