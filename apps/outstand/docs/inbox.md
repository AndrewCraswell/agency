# Inbox drafts and reply rules

Inbox shows a conversation’s latest sentiment. The simulator classifies new comments and direct messages as Negative, Question, Positive or Neutral. It checks complaints before questions and questions before praise. Search and filters work across the current workspace selection.

## Suggest a reply

Choose **Suggest reply** for an empty draft, or **Rewrite** and then **Suggest reply** for an existing draft. Read and edit the preview, then choose **Use suggestion**. Cancel keeps the original draft. Suggestions use local templates, recent messages, the workspace’s voice, tones, preferred words and greeting rules. An unanswered complaint takes priority over a polite follow-up. Team notes stay private. Check the details before approving a reply.

## Set a rule for a post

In **More options**, open **First comment and auto-replies** and enable **Auto-replies**. Editors, admins and owners can configure a rule.

- Separate keywords or phrases with commas. Any whole phrase can match, regardless of case.
- Add a sentiment or another keyword list to require both conditions. Leave the first list empty to match by sentiment alone.
- **Fixed reply** uses the entered text. **Suggested reply** adapts the greeting and preferred words. Write customer-facing text in both modes.
- **Review replies before sending** starts on. If **Review suggested auto-replies** is enabled in the workspace’s approval settings, each suggested reply needs approval.
- **Test rule** previews a sample comment without creating a conversation. Choose **Save options**, then save the post.

## Review a match

A rule runs on the first imported comment in a thread on a published post. It skips direct messages, later messages, unmatched comments and existing drafts. The same event cannot trigger a second reply. If review is required, open the conversation marked **Needs approval**, choose **Review draft** and edit, approve or discard it. Saving a draft leaves approval pending.

Automatic replies use the local delivery queue. The worker checks account access, workspace permissions, post and rule state again before recording a receipt. A new message cancels a queued automatic reply. Failed deliveries leave the draft available for review. Inbox activity records rule changes, matches, approval decisions and delivery outcomes.

All delivery is simulated. No comment or message is sent to a live social account.
