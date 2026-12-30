'use strict';
const {defineBoolean}=require('firebase-functions/params');
const {HttpsError}=require('firebase-functions/v2/https');
const required=defineBoolean('ENFORCE_APP_CHECK_CALLABLES',{default:false,description:'Enable only after verified App Check client rollout'});
function checkAttestation(request){if(required.value()&&!request.app)throw new HttpsError('failed-precondition','Update the app or open it in a supported browser.');}
module.exports={checkAttestation};
