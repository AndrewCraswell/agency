# Report sharing

## Choose what the client sees

In **Client reports**, choose a reporting period, search by title or workspace and filter by status. Escape clears the search. **New report** includes the past twelve months and earlier months with results for the chosen workspace. In a draft, **Undo summary change** restores your commentary after you apply a suggestion. Editing the text clears that option.

Open **Report options** and choose **Sections and branding** to change the channel results, best posts, comparison, next steps and client colors. Best posts require the reach measure. Preview the report to save the choices. Shared copies and PDFs use the saved options. For an editorial report, choose a primary goal and enter a positive whole number as the target. Include that measure to show its target in the reader, shared copy, printout and PDF. The PDF repeats the period, workspace and page count and keeps short result rows together.

## Share a saved copy

In a local workspace, open a report. Choose **Report actions**, then **Share report** for an existing delivery or **Delivery preferences** for a draft. In the editor, **Share report** first saves your changes.

Signed-in organizations default to **Invited recipient only**. Enter the email for a reviewer who has accepted an invitation for this client. They must sign in with that account to read the report. The Worker checks their workspace grant on each visit. Removing the grant blocks access.

**Anyone with the link** allows viewing without signing in. This is the only option in the sample organization. **Copy private link** creates a read-only copy and copies its URL. The link expires after 30 days. Localhost links work only where the development server is reachable. The client receives the selected results and commentary. The recipient address, private notes, organization records and original media stay out of the response.

Changes to the draft do not change an existing copy. Revoke access before sharing a new version. Revocation blocks future loads. It cannot recall an open page or a downloaded file. Delivery history records link creation, first access and revocation or expiry. An open records a successful request, without identifying the person who opened it.

The local sample and authorized organization owners and admins can manage links. The Worker checks organization scope and revision and signs a random link ID with a report-specific purpose. The signature travels in a URL fragment. The reader submits the token to a separate endpoint, which checks the signature, expiry, revocation and report ownership before returning an uncached response.

## Save a PDF

Use **Download PDF** in the reader. The reader and PDF use the same client data. **Report actions** also offers **Print report**. The PDF uses the bundled Inter fonts.

To export analytics, select **PDF report** and choose an account or all accounts. **Export** downloads the selected results as a PDF with totals and a breakdown by post and account. Choose **CSV file** instead for a spreadsheet.

## Test report delivery

In a draft’s **Delivery preferences**, enter up to ten addresses, separated by commas. Outstand removes duplicates and creates each copy separately. A restricted link still requires one invited reviewer. The sample and signed-in owners can choose **Create test copy**. This captures the current report and attachment setting without changing the schedule or marking the report sent.

Open **Notifications**, then **Test inbox**, to read the copies and download the attached PDF. **Delivery history** identifies each test copy separately from scheduled deliveries and link activity. When **Attach a PDF** is on, the local worker saves the rendered PDF bytes at delivery time. The development server renders the same React PDF template as the reader. Its internal renderer accepts validated client data over loopback only.

## Prepare a monthly draft

Open **Delivery schedules** from the reports list and choose a draft by workspace, month and title. Each workspace can have one active monthly schedule. In **Delivery schedules**, pause the current schedule before starting another. Pausing also holds automatic delivery for pending monthly reports. Resuming can release these reports. Changing a schedule leaves previously delivered reports intact.

With review on, you can save a schedule without entering an email address. Saving opens the delivery settings for that same draft. Reloading the page keeps the draft selected.

Set **Repeat monthly** and choose a schedule. Opening Reports checks for due drafts. The local worker also checks signed-in organizations in the background. After 9 AM Pacific on the first weekday or first Monday, Outstand looks for the previous calendar month’s measured posts. It skips months without results, existing reports and periods at or before the source report. Returning to Reports checks again.

The new draft keeps the selected sections and recipients. Add a fresh summary and next steps. Review is on by default. With review off, the local worker queues a recurring report when prepared or a dated report at 9 AM in the workspace time zone. At least one valid recipient and saved results are required. Signed-in owners can refresh delivery status and inspect the receipt for each recipient. The worker retries failed jobs up to five total attempts. Choose **Retry delivery** after those attempts fail. Changes to the report or destination invalidate the queued copy. No email leaves the sandbox.

## Compare months and plan delivery

In report options, enable comparison under Sections and branding. When more than one earlier month is available, choose a comparison month. Previewing captures the results for that comparison. A monthly schedule keeps the interval, so comparing a month with the same month last year stays a year apart.

Choose the first weekday, first Monday, fifth or fifteenth at 9 AM Pacific. Delivery schedules shows the next run, recipient and review requirement. Pause a schedule to hold pending monthly reports. Resuming may release a pending report. Automatic delivery stays in the local test inbox.

For clients with results access, the portal uses the report's selected measures and sections. Hiding reach hides the chart. Hiding comparisons or top posts also removes the corresponding data from the client response.
