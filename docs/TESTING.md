# Release verification checklist

Use this checklist after the frontend, Worker and Supabase migrations have been deployed. Do not enable automatic publishing until the manual tests pass.

## 1. Workspace and Meta connection

- [ ] Create the first workspace with the owner account.
- [ ] Enter Meta App ID, App Secret, Graph API version and exact Worker callback URL in Settings.
- [ ] Confirm the callback URL exactly matches Meta Developer settings.
- [ ] Connect the Facebook Page and linked Instagram professional account.
- [ ] Run Test connection and confirm each account passes.
- [ ] Confirm no access token appears in browser responses, page source or console output.

## 2. Manual publishing tests

Test only with a Page/account you control and a clearly labelled test caption.

- [ ] Facebook text Feed post.
- [ ] Facebook single-image Feed post.
- [ ] Facebook image carousel.
- [ ] Facebook video Feed post.
- [ ] Facebook Reel.
- [ ] Instagram single-image Feed post (JPEG).
- [ ] Instagram image carousel (JPEG images).
- [ ] Instagram Feed video.
- [ ] Instagram Reel.
- [ ] Instagram image Story on an eligible Business account.
- [ ] Instagram video Story on an eligible Business account.
- [ ] Select multiple accounts and confirm each destination receives its own result.
- [ ] Confirm unsupported format, permission and expired-token errors are visible and not blindly retried.
- [ ] Confirm uncertain network outcomes are flagged for manual checking to avoid duplicate posts.

Facebook Page Stories are not enabled in this release.

## 3. Media and history

- [ ] Upload an image and a video.
- [ ] Confirm media remains private and image previews use short-lived signed URLs.
- [ ] Reuse uploaded media in a second post.
- [ ] Confirm a media file referenced by a post cannot be deleted.
- [ ] Delete a post history record and confirm the media file remains.
- [ ] Export publishing history to CSV and print/export PDF.
- [ ] Confirm records remain until manually deleted.

## 4. Scheduling and queue

Keep SCHEDULER_ENABLED unset or false during manual tests.

- [ ] Save a future scheduled post and verify it remains scheduled while the scheduler flag is off.
- [ ] Reschedule it and return it to drafts.
- [ ] Add a post to the automatic queue.
- [ ] Set daily limits, publishing days and timezone.
- [ ] Enable the emergency stop and confirm no automatic destination is claimed.
- [ ] After manual Meta tests pass, set SCHEDULER_ENABLED=true.
- [ ] Test one scheduled post, then one queued post with automatic queue enabled.
- [ ] Confirm retries stop after three temporary failures and permanent failures are not automatically retried.
- [ ] Confirm an interrupted/uncertain publishing attempt is flagged for manual verification.

## 5. Optional failure email

- [ ] Configure a Resend API key, verified sender and recipient.
- [ ] Trigger a controlled permanent test failure.
- [ ] Confirm the in-app notification is created and the failure-only email is delivered.

Do not use real customer-facing content for initial verification. Remove test posts from the social platforms manually after confirming the workflow.
