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
