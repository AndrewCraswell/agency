# Client review in a local sample

Open **Settings** and choose **Approvals** for the client. New clients start with internal review. Select the channels that need client sign-off or choose them on the post. A post can include text, images or an article.

- **In order** sends work to the team first. After the final internal approval, the selected versions appear in the client queue.
- **One step** goes straight to client review when a client decision is required.
- **Off** skips the approval steps. Contributors still need a team member to approve their submissions.

When several reviewers must approve and no one has voted yet, **Client sign-off** shows how many approvals each version needs. As decisions arrive, the panel shows who approved which versions.

Choose how many people must approve each channel. **Everyone listed** uses the reviewer list saved for that round. Each email address counts once per channel. A reviewer can approve Instagram now and return to a different version later.

## Configure internal review

Select **In order**. Name up to six steps in the order they should run. Enter the email addresses of editors with access to this workspace. Choose **Anyone**, **Two editors** or **Everyone** for each step. A blank list with **Anyone** allows any eligible editor. Listing an address does not grant access. Only a named editor who still owes a vote can approve a restricted step. The client sees the post after the required internal votes.

Choose **Copy**, **Media** or **All content** for each step. With **Restart at affected step**, resubmitting a change request preserves completed steps up to the first incomplete step, changed rule or affected part of the post. That step and all later steps need fresh decisions. For example, a new image can keep a completed copy check when media review comes second. If a contributor resubmits a post and all completed steps still apply, the last internal step runs again so an editor checks the new version.

Set **Internal reminder** for editors and **Remind after** for clients. The local worker prepares reminders for named reviewers who still owe a decision on the active step. It checks the round, step and recipient again before adding a message to the test inbox. **Never** disables automatic reminders for that stage. No external email is sent.

## Choose which posts need client approval

In **Settings**, open **Approvals** and choose **Applies to**. With **Selected accounts**, turn on the accounts that need client approval. If none are selected, all channels need approval. Accounts on the same platform share one version. If any destination on that platform needs approval, the decision covers the whole version.

With **Selected labels**, enter up to 40 labels separated by commas. Matching ignores capitalization. A match on a label, article tag, hashtag or format includes every channel on the post. Save the changes before starting a review. Reviews already in progress keep their steps.

## Set a deadline or skip a step

Choose **Send for review** in the composer. Check the channels and choose **Guest access**. **Workspace members only** prevents sharing that round by link. You can leave **Review by** blank. A deadline uses the workspace time zone and must be in the future. If you schedule automatically, the deadline must come before publication. Choose a different time if the clock change skips or repeats the hour.

Admins can select **Skip this step** for internal review or clear a required channel. Enter the reason for the exception. The audit log records the person, post version, change and reason. Starting another review applies the workspace rules again.

## Try the guest experience

1. In a fresh sample, choose Northwind Coffee. Send a post with two versions for review and approve it internally.
2. In **Approvals**, open **Shared links** and choose **Share selected posts**. Enter `jordan@example.com`, select the post and choose **Create review link**.
3. Open **Test inbox**. The invitation and six-digit code arrive as separate local messages. Choose **Open guest review** and enter the code. Both messages stay in the sandbox. This does not verify ownership of a real address.
4. Approve one version. Check that the other still needs a decision. Review the remaining version and inspect the decision history. Repeat with `alex@example.com` to meet the sample’s two-reviewer requirement.
5. Revoke the link in the organization. Reload the guest page to check that access has ended. Recorded decisions stay in the history.

A code lasts ten minutes and permits five attempts. Each successful verification starts a session of up to eight hours. Issuing a new code ends the previous session. Links expire after 7, 14 or 30 days, with 14 days as the default. Revocation and expiry end access even during a session.

Reopening the same invitation in a verified browser resumes the review while its session is active. If the code has expired, ask the team for another one, then choose **Check for a new code**. In **Shared links**, an admin can see when a code has expired and choose **New code**. A new code leaves the link’s expiry unchanged.

## Compare versions and check progress

Choose **Compare versions** to read the captions and first comments for the channels awaiting your approval.
Signed-in reviewers can compare the last version they approved with the current title, caption, first comment, publishing time, location and image description for that channel.
If the media changed, check the current preview. A guest link only shows the current versions on that
invitation. Private draft history stays with the team.

Select a channel before you leave a comment. Switching channels keeps a separate draft and audience for
each one. **Reply** keeps feedback with the original discussion and its audience. Filter discussions to see open or resolved feedback. Team members can **Resolve** a comment when the change is ready or **Reopen** it for another
look. The message stays in the discussion. Neither action changes a vote or approves the post.

In the queue, J and K move between posts. A and R focus the approval and change controls. Press Enter to open the selected dialog. These shortcuts stay off while you type feedback.

**Review history** shows decisions and shared comments on the latest versions, including how many approvals each channel has received. Comments stay with the revision, review round and channels they were written for. A comment covering several channels appears only when the reviewer can see them all.

In **With clients**, check **Client reminders** for the next reminder and any listed reviewers still needed. **Add reminder** records an in-app reminder. It sends no email.

To test a failed invitation in the sample, select **Simulate a delivery failure** before creating the link. No message appears in the test inbox and the link stays inactive. Reopen **Shared links** and choose **Retry delivery**. The same link becomes usable with a new code. If the review has changed or expired, share the current versions in a new link instead.

## Revisions and scheduling

The link covers only the selected versions. If the team edits a post, refresh the queue and share the new revision. A stale decision cannot approve a replacement. Requesting changes returns the post to the team. **Keep previous approvals** retains eligible votes only for unchanged versions when the team resubmits.

**Schedule after approval** adds the post to the local calendar once all required decisions are in. The post needs a valid future time and no conflicts on its accounts. Paused clients and posts that fail validation stay approved for follow-up. No content is sent to a platform.

## Review the client calendar and results

Open **Calendar** to see the shared schedule in the workspace time zone. Switch between **Week** and
**Month** to keep the date in view. Filter by channel to count only the posts that need your decision
there. **Review** opens that version. Open a post without a review button to read its details.

While writing a comment, choose **Clear comment draft** to start over. You can use **Restore comment
draft** before you type a replacement or leave the post. This only affects the selected channel.

In **Approvals**, open **Review history** to check first comments, replies and resolved discussions.
When you have more than four posts in your history, search by title or channel. **Continue review**
returns you to a post that still needs your decision. Once you finish, your history appears automatically.

Signed-in reviewers can open **Results** when the agency shares a report. Select a period, open the
report and choose **Download PDF** to save a copy. Guest links only open the requested reviews.

## Conditional internal steps

In Settings, open Approval workflow and expand a step. Choose individual email addresses, admins or editors. Use At least to require a specific number of distinct votes. The app checks the current role when a reviewer votes and again before a reminder goes out. A role step needs enough eligible members when you start review.

Match a step to channels, account IDs or labels. One match includes the step. A deadline of 1 to 720 hours starts when the step becomes active. The earlier of this deadline and the post deadline can bring a reminder forward. Choosing Never stops reminders. A missed deadline never grants approval.

An admin can omit a step for a single review by recording a reason. Other steps stay in order. Contributors still need an internal check. When restarting after feedback, a change to the applicable steps or their reviewed content invalidates the affected votes.
