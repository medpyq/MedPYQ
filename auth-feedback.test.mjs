import test from 'node:test';
import assert from 'node:assert/strict';
import {authErrorMessage,RESET_SENT_MESSAGE,RESET_RETURN_URL,setAuthFeedback} from './auth-feedback.mjs';
test('wrong password, user not found and invalid credentials have indistinguishable login feedback',()=>{
 const message=authErrorMessage('auth/invalid-credential');
 for(const code of ['auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials'])assert.equal(authErrorMessage(code),message);
 assert.match(message,/Email or password is incorrect/);
});
test('network, rate limit and expired reset errors are actionable',()=>{
 assert.match(authErrorMessage('auth/network-request-failed'),/internet/);
 assert.match(authErrorMessage('auth/too-many-requests'),/wait/);
 assert.match(authErrorMessage('auth/expired-action-code','action'),/expired/);
 assert.match(authErrorMessage('auth/unknown-upstream-error'),/try again/);
});
test('neutral reset instructions and canonical return URL',()=>{
 assert.match(RESET_SENT_MESSAGE,/If an account exists/);assert.match(RESET_SENT_MESSAGE,/Spam or Junk/);
 assert.equal(RESET_RETURN_URL,'https://medpyq.com/?account=1');
});
test('inline UI text is not interpreted as markup',()=>{
 const el={style:{}};setAuthFeedback(el,'<script>');assert.equal(el.textContent,'<script>');assert.equal(el.style.display,'flex');setAuthFeedback(el,'');assert.equal(el.style.display,'none');
});
