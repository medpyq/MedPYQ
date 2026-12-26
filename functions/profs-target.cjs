'use strict';
const {defineString}=require('firebase-functions/params');
// Explicit target params also allow an isolated Spark staging project without touching prod.
const targetProject=defineString('PROFS_TARGET_PROJECT_ID',{description:'Profs Firebase project ID (use an isolated Spark target for staging)'});
const targetURL=defineString('PROFS_TARGET_DATABASE_URL',{description:'Exact Realtime Database URL for the Profs target'});
const allowedOrigin=defineString('PROFS_ALLOWED_ORIGIN',{description:'Exact HTTPS origin of the Profs checkout',default:'https://mbbsprofsprep.github.io'});
function targetConfig(){
 const projectId=targetProject.value(),databaseURL=targetURL.value();
 if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId))throw Error('Invalid Profs target project');
 const url=new URL(databaseURL),allowed=[projectId+'.firebaseio.com',projectId+'-default-rtdb.firebaseio.com'];
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!(allowed.includes(url.hostname)||url.hostname===projectId+'-default-rtdb.asia-southeast1.firebasedatabase.app'||url.hostname===projectId+'-default-rtdb.europe-west1.firebasedatabase.app'))throw Error('Profs target database does not match configured project');
 return {projectId,databaseURL:url.origin};
}
module.exports={targetConfig,allowedOrigin};
