# MedPYQ password reset email activation

The Firebase project currently rejects template updates. The frontend changes can deploy independently. Existing Firebase reset links remain usable. Do not change the action URL before deploying and checking auth-action.html.

After Firebase Support restores template editing, edit Authentication > Templates > Password reset:
- Sender name: MedPYQ
- Subject: Reset your MedPYQ password
- Action URL: https://medpyq.com/auth-action.html (test password reset and other action modes; see handler fallback)
- Message: use the branded HTML below. The %LINK% variable must remain intact.

```html
<div style="background:#f4f6f8;padding:24px 12px;font-family:Arial,sans-serif;color:#334155"><div style="max-width:480px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden"><div style="background:#0f2b52;padding:20px 24px;color:#fff;font-size:24px;font-weight:bold;border-bottom:4px solid #eebb4d">MedPYQ</div><div style="padding:26px 24px"><h1 style="font-size:23px;color:#0f2b52;margin:0 0 16px">Reset your password</h1><p style="font-size:15px;line-height:1.6;margin:0 0 22px">We received a password reset request for your MedPYQ account. Use the secure link below to choose a new password.</p><p><a href="%LINK%" style="display:inline-block;background:#0f2b52;color:#fff;text-decoration:none;font-weight:bold;padding:13px 24px;border-radius:8px">Reset password</a></p><p style="font-size:13px;color:#64748b;line-height:1.6">If you didn’t request this change, ignore this email. Your current password will remain unchanged.</p></div><div style="border-top:1px solid #e2e8f0;padding:16px 24px;font-size:12px;color:#64748b">MedPYQ · Account security</div></div></div>
```

For deliverability, use Firebase custom sending domain verification or a reputable transactional SMTP provider authenticated with SPF and DKIM, with DMARC alignment. Never overwrite existing DNS mail records without checking for conflicts. Inbox placement is not guaranteed. Send only a test reset to an account you own when checking delivery. Do not disable rate limits or email enumeration protection. No external mail provider is configured by this release.
