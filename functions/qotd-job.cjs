'use strict';
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {getDatabase}=require('firebase-admin/database');
const {fillDaily}=require('./qotd-core.cjs');
// Each run covers today and tomorrow in IST; existing admin-selected entries are preserved.
exports.refreshPublicQotd=onSchedule({schedule:'0 3 * * *',timeZone:'Asia/Kolkata',region:'us-central1',memory:'256MiB',timeoutSeconds:300,maxInstances:1,retryCount:3},async()=>{
 const result=await fillDaily(getDatabase());
 console.log('Public QOTD refresh:',JSON.stringify(result));
});
