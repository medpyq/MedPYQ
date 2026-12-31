// Shared student-friendly Firebase Authentication feedback.
export function authErrorMessage(code, mode='login') {
  const key=String(code||'').replace(/^auth\//,'');
  const generic='Something went wrong. Please try again.';
  const common={
    'invalid-email':'Enter a valid email address.',
    'network-request-failed':'Check your internet connection and try again.',
    'too-many-requests':'Too many attempts. Please wait a while, then try again.',
    'user-disabled':'We could not sign you in. Contact MedPYQ support if the problem continues.',
    'operation-not-allowed':'This sign-in method is temporarily unavailable. Please contact support.',
    'weak-password':'Choose a stronger password with at least 6 characters.',
    'password-does-not-meet-requirements':'Choose a password that meets the account security requirements.',
    'email-already-in-use':'Could not create an account with these details. Try signing in or resetting your password.',
    'expired-action-code':'This reset link has expired. Request a new link.',
    'invalid-action-code':'This link is invalid or has already been used. Request a new link.'
  };
  if(['invalid-credential','invalid-login-credentials','wrong-password','user-not-found','missing-password','invalid-password'].includes(key)){
    return mode==='reset'?'If an account exists for this email, a reset link will arrive shortly.':'Email or password is incorrect. Please check your details or reset your password.';
  }
  return common[key]||generic;
}
export function setAuthFeedback(el,message){
  if(!el)return;
  el.textContent=message||'';
  el.style.display=message?'flex':'none';
}
export const RESET_SENT_MESSAGE='If an account exists for this email, you’ll receive a password reset link. Check your inbox, Spam or Junk folder.';
export const RESET_RETURN_URL='https://medpyq.com/?account=1';
