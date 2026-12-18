# Product scope

## Included product modules

Dashboard; social account connections; text/image/carousel/video/Reels/Stories creation where supported by Meta; AI assistant; calendar; queue; media library; permanent publishing history with manual deletion; daily/weekly analytics and PDF/CSV exports; dashboard/browser notifications and failure-only email; public feed widgets; secure management embeds; settings; storage monitor and manual cleanup; system health; backup/restore; emergency stop.

## Business model architecture

The first workspace is EDDYMAN TECHS. The schema is workspace-scoped and supports future businesses with independent social accounts, content, media, limits, integrations and administrators. No cross-workspace access is permitted.

## Product rules

- No WhatsApp in the current scope.
- No audit log in the initial product.
- AI never selects accounts or destinations.
- Shared and per-account daily limits are enforced server-side.
- Missed scheduled posts are held for the next permitted slot.
- Temporary publishing failures retry at most three times; permanent errors are not blindly retried.
- Facebook and Instagram destinations are processed independently.
- History and media are retained until manually deleted.
- Deleting a history record does not automatically delete shared media.
- Emails are sent only for failed publishing.
- Emergency stop pauses automatic publishing without deleting queued or scheduled posts.
- No paid billing or upgrades without explicit administrator action.

## Current implementation status (first live publishing release)

- Secure private media upload and media reuse are implemented through Supabase Storage.
- Facebook Page publishing adapters: text Feed, single-image Feed, image carousel, and video Feed.
- Instagram professional account adapters: single-image Feed, image carousel, Feed video, Reels, and image/video Stories.
- Facebook Page Reels and Stories are not enabled yet.
- Posts can be saved as drafts, scheduled for a future date/time, or manually published after preview.
- A five-minute Worker Cron queue processor exists. It remains disabled unless the Cloudflare Worker variable `SCHEDULER_ENABLED=true` is explicitly set after live tests.
- Queue limits, allowed weekdays, timezone and emergency stop are persisted in Supabase.
- Publishing attempts and per-destination outcomes are retained; publishing history supports pagination, CSV/PDF print export and manual deletion.
- Media files are retained when a post history record is deleted. Media deletion is manual and blocked while a post still references the file.
- Failure notifications are stored in the app. Optional failure-only email uses Resend when its API key, verified sender and recipient are configured.

Meta API publishing has not yet been tested against the owner's deployed Meta app and live connected accounts. API permissions, app review, account eligibility, media processing and production callback configuration must be verified before production use.
