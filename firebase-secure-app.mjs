import {initializeApp as firebaseInitializeApp} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {initializeAppCheck,ReCaptchaEnterpriseProvider} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app-check.js';
import {APP_CHECK_SITE_KEYS} from './app-check-config.mjs';
export * from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
const initialized=new WeakSet();
export function initializeApp(...args){
 const app=firebaseInitializeApp(...args),key=APP_CHECK_SITE_KEYS[app.options.projectId];
 if(key&&!initialized.has(app)){
  try{initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(key),isTokenAutoRefreshEnabled:true});initialized.add(app);}
  catch(e){console.warn('App Check initialization failed; check authorized domains and provider registration.',e.code||'configuration error');}
 }
 return app;
}
