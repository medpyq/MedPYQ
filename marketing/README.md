# MedPYQ organic marketing

This independent campaign does not deploy Hosting, invoke Firebase, change payments, access user information, or extract questions. The first campaign is 30 original, non-clinical study tips, not paid PYQs. Every active day generates a 14-second vertical MP4 (silent AAC), a still card and captions for Instagram, Facebook, YouTube, Telegram and WhatsApp. Instagram, Facebook and YouTube are queued through Buffer; Telegram is sent to the configured public/owned channel; WhatsApp is manual share only. No ads or unsolicited messages.

## One-time setup (phone compatible)

1. Create a Buffer account at https://buffer.com/ and connect only the official MedPYQ Instagram professional account, Facebook Page and YouTube channel that you want to use. Choose suitable weekly/daily posting times in each Buffer queue (one slot per day recommended), set timezone to Asia/Kolkata, and add https://www.medpyq.com/ to the Instagram bio.
2. At https://publish.buffer.com/settings/api generate an API key. If scopes are offered, enable only account/channel reads, asset upload/read and post creation. Add it as repository secret **BUFFER_API_KEY** in https://github.com/medpyq/MedPYQ/settings/secrets/actions. Never put this key in source code or chat.
3. In https://developers.buffer.com/explorer.html use the key locally to query `query { account { organizations { id name } } }`. Then use `query { channels(input: { organizationId: "YOUR_ORGANIZATION_ID" }) { id name service } }`. Confirm the IDs match the official accounts. Clear the key from the explorer afterwards.
4. Add repository variables at https://github.com/medpyq/MedPYQ/settings/variables/actions:
   - BUFFER_ORGANIZATION_ID
   - BUFFER_INSTAGRAM_CHANNEL_ID (optional)
   - BUFFER_FACEBOOK_CHANNEL_ID (optional)
   - BUFFER_YOUTUBE_CHANNEL_ID (optional)
   - MARKETING_START_DATE (YYYY-MM-DD, IST; choose the next day)
   - MARKETING_ENABLED (keep false until ready)
5. Optional Telegram: create a bot using https://t.me/BotFather, grant it permission to post only in the official MedPYQ channel, store TELEGRAM_BOT_TOKEN as a GitHub secret and TELEGRAM_CHANNEL_ID as a repository variable (channel @username or -100... ID). Do not use individual recipients or unsolicited group messaging.
6. Open GitHub Actions > MedPYQ organic marketing > Run workflow. Download the preview artifact to check the video, card and captions. Manual runs never publish, even with MARKETING_ENABLED=true.
7. Once accounts, content and posting slots are verified, set MARKETING_ENABLED=true. Scheduled runs begin at approximately 08:00 IST; Buffer queues at the next available slot, not necessarily 08:00. Missing/mismatched/paused Buffer accounts fail closed. All credentials are passed only to scheduled live steps; preview works without credentials.
8. Review Buffer's queue and Telegram after the first scheduled run. A queue acceptance is not confirmation of publication. The API may reject a full queue or incompatible channel. The workflow does not bypass platform limits or retry failed writes automatically. WhatsApp assets are in the preview artifact for manual sharing.

## Reliability and scope

- Daily campaign is finite: day index relative to MARKETING_START_DATE; no skipped-day backlog, no repeat after day 30. Add/review a fresh campaign and deliberately change start date for a new run. Until configured, previews use the first post.
- The job is serialized; a dated artifact is reserved before writes, and manual runs/reruns do not publish. Failed or ambiguous writes are not automatically retried, to avoid duplicates. Do not delete the reservation artifact or rerun via other means without checking each channel.
- To pause, set MARKETING_ENABLED=false; posts previously queued in Buffer must be paused/removed there separately. You can also disable the Actions workflow. Scheduled workflows may be disabled by GitHub if inactive; monitor Actions periodically.
- No API keys or customer details in public artifacts. Preview assets contain only generic study advice. Captions use channel-specific UTM parameters except Instagram (bio link).
- Live publishing isn't tested without authorized accounts. Local unit tests use mocks. Documentation: https://developers.buffer.com/guides/getting-started.html, https://developers.buffer.com/guides/hosting-media.html, https://developers.buffer.com/guides/character-limits.html, https://core.telegram.org/bots/api.
