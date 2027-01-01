# Outstand desktop app

[Local simulation](simulation.md) isolates provider, email and billing operations. The local app runs on TanStack Start and React. A Cloudflare Worker handles Better Auth, organization and workspace storage and provider requests. `Outstand.pen` on the Desktop is the design reference.

The Worker enables `fetch_redirect_error` so authenticated requests to Zernio, Firecrawl and the email service can reject redirects. Without this flag, the current runtime rejects the request before contacting the service.

## Open a workspace

On a fresh checkout, create `.dev.vars` in `apps/outstand`. Set `BETTER_AUTH_SECRET` to a new random value for this checkout. The local simulator needs no provider keys. Leave production credentials out of the file.

Run `pnpm --filter outstand exec vp dev` from the Agency root. The development server uses [port 4137](http://127.0.0.1:4137/today). Postinstall generates the Base UI Vega package with BuildKit's shadcn-sync CLI. The generated files live under `node_modules`.

- Open **Today** in a fresh browser context to get a private sample organization. The Worker seeds local D1 once for that browser. Dates use the week the sample was created.
- Open [Create account](http://127.0.0.1:4137/register) for an empty organization. Enter the organization and workspace names, add a brand voice, and connect accounts or skip to drafts.
- Press **C** to start a post. Use **Ctrl+K** or **Cmd+K** to find a client, post or design view. Text and articles can be saved without media.
- Use **Send for review** to move work to the local approval queue. After approval, choose a future time to put the post on the calendar. The planner uses the workspace scheduling time zone.

## What gets saved

Each new user starts with a personal organization. They can create or join other organizations. [Organization access](organization-access.md) describes permissions and provider setup. The local sample uses an isolated cookie instead. D1 stores rows for workspaces, posts, media, conversations, reports, accounts, metrics and alerts. The Worker validates collection IDs and references, then commits changes with an organization revision check. A conflict keeps the editor open. Download the unsaved organization data before reloading.

Choose JPEG, PNG or WebP images up to 25 MB. The uploader fits them to the 1.5 MB storage limit. MP4 and WebM clips can be up to 25 MB. Local D1 stores clips in chunks and serves byte ranges for playback and seeking. The Worker checks organization and workspace access before serving an upload. Reviewers only have access to media in their shared posts and eligible reports. Sample analytics come from seeded daily measurements. Report exports use those stored records.

## Desktop workflows

- **Today** shows the weekly posting goal and adds each cross-post once. Edit targets to track monthly totals or additional goals by channel and format. Open a client to see upcoming content, including text and articles without artwork. On a laptop, select the date range in the header to change weeks.
- In **Publishing results**, filter **History** by delivery status to see which channels need attention. The destination table keeps every channel visible.
- **Planner** supports a five-day window, a compact seven-day calendar, an hourly grid, a month view, a list and a feed. Choose the week layout to change density or open **Feed** from the compact view. In **Month**, hover over a day or tab to its plus button to start a post. A stack opens the posts at that time. In a post preview, use Left and Right to browse individual posts in the visible date range. Press Esc to return to the calendar. The feed shows social and text posts for the selected month. Day notes belong to a client. Only notes explicitly marked **Client can see** appear in that client’s calendar preview.
- **Compose** supports carousels, individual photo descriptions, channel comparisons and blog metadata. On the Instagram tab, drag a photo or use the arrow keys to frame it. Choose **Apply crop** on each slide, then save the draft. Other channels keep the original framing. The full photo editor saves a new file in the library. Save the post to retain changes to its media and descriptions. Video editing stays in the browser. Export a local WebM or a cover image.
- **Blog articles** store the site and destination with the draft. Choose a blog under **Accounts, Blog sites** to start a draft with a connected account and blog ID. The manual Shopify picker also supports offline choices.
- **Brand kit** lets you choose a logo and workspace cover from the client’s own media. The cover appears in the setup preview. Create templates from existing posts or start with text. Use **Save changes** to keep templates with the client.
- **Approvals** separates team discussion from client previews. Choose a client in the header, then filter the review queue by destination account. Open each channel tab to check its version. Choose **Approvals** in the header to return to the full list. Publishing results can show different outcomes for each channel. The inbox stores reply drafts and private team notes. Search can open a specific conversation.
- **Analytics** filters stored results by channel, period and content format. A post’s export is scoped to that post. Video comparisons use the selected pair. Open **Data sources and freshness** in a local sample to refresh the sample or download an example file for a JSON import. A newer observation replaces the same client, post and channel. A conflicting observation at the same time is rejected. Missing paid breakdowns stay unknown.

## Reviewing a busy week

On a client’s Today page, Coming up previews four posts. Choose See all to expand the compact list and Show less to return to the preview. Recent activity opens the corresponding message or published post.

The filters on Today count up to three priorities shown there. Choose **View all** to page through outstanding issues. Filtering changes the visible list and starts at the first page. Open **All commitments** to expand a client’s posting targets.

The compact Planner preview opens the time slot with the most posts. When two slots have the same count, it favors the one with work left to publish.

In **Planner**, drag a post to a new time or focus its card and press **M**. Check the date and time before saving. The planner warns about conflicts on the same account. In **List**, filter by account, label or text and select matching posts. The selection toolbar stays below the scrolling rows. Depending on their status, you can change labels, reschedule, submit for review or delete drafts. Export the filtered list to CSV.

**Today** brings overdue and upcoming work together across clients. Open a priority to act on it. With **All clients** selected, **Suggest drafts** starts with the client who has the largest weekly shortfall and published material to draw from. When available, the suggestions include a text post alongside a photo. Recent activity links back to the affected work.

Open **Approvals** to check pending versions and reviewer decisions. See [Client review](review-workflow.md) to try a guest link without sending an invitation.

In **Notifications**, filter alerts and mark them read. Under notification settings, choose which events to include and preview the digest. The sample sends no email or chat messages.

**Audit log** shows up to 500 recent events. Choose a workspace, action or date range and search for a person or change. Export the matching events to CSV.

## Local provider settings

Keep secrets in the ignored `.dev.vars` in this directory. The Worker reads `BETTER_AUTH_SECRET` for sign-in and uses the local D1 binding `DB`. Provider credentials stay on the server.

- With `ZERNIO_API_KEY`, signed-in users can start a supported social connection from [Accounts](http://127.0.0.1:4137/accounts). Confirming the action can create a profile at Zernio. The provider manages sign-in. No account is connected by opening the page.
- With `FIRECRAWL_API_KEY`, a signed-in user can import the public HTTPS homepage during local onboarding. Each import uses Firecrawl credits. Review the imported text, colors, tone and logo before saving. The logo must be a supported image on the same HTTPS site and allow browser access.
- The app has no Langfuse dependency.

## Implementation limits

The 168 desktop routes include alternate states and laptop layouts. Some share a screen and depend on the current data. The comparison uses the seeded organization. Live dates, content and component layouts differ from Pencil.

In **Settings**, open **Approvals** to set separate reminder intervals for the team and the client. Remind someone manually or reopen the organization to check for due reminders. A closed organization has no background reminder job.

Schedules and replies remain local. Live publishing, inbox and performance ingestion, guest email verification, hosted writing services, AI video tools and billing are unfinished. Password recovery and verification require a configured sender. Production deployment requires its own D1 configuration, application URL, provider access policy and secrets.

## Check a change

Run `pnpm exec tsc --noEmit` and `pnpm exec vp build` from this directory. With the local app running and Playwright Chromium installed, run `node --test tests/*.test.mjs` and `node tests/capture.mjs`. The capture command writes browser images and element bounds to `tests/results`. Set `OUTSTAND_BROWSER` for a Chromium executable outside Playwright's default location.

## Reviewing the desktop sample

Use a new local sample for comparison. Select Northwind Coffee for workspace-specific frames. Client names, dates and
results follow the selected workspace. In Accounts, choose Connect an account, I’ll sign in now, then Google Business
and Preview locations. The sample saves the selection from the client’s brand kit without contacting Google.
Signed-in workspaces use the destinations returned by the provider. Choose **Reconnect** on a disconnected or expiring account. Check the platform and client before continuing. **Access requests** shows each requested platform and its connection status.

In the sample, Preview invitation saves the message and requested platforms together before loading the email.
Choose **Preview portal** to try connecting one account or finishing later. This preview cannot send mail, create a live link or access a social account. Accounts that expire within seven days appear under **Needs action** and on Today. A client checklist stays open until the provider’s expiration time, even for a link that lasts more than 25 days. The screenshot check waits for the email heading inside the frame.

For the May example, open Client reports, search for May 2026 and open Northwind Coffee’s saved report.
Report actions opens the delivery detail. The 18 published posts count once each, even when they went to multiple
channels. The same post can count toward multiple commitments. Historical reports without a delivery snapshot
show “Not recorded.” Refresh results updates a draft. It cannot change a sent report.


The local sample reads the organization projection and saves changed records in the local database. Each of the six clients has review queues, conversations, published posts, measurements and reports. The client switcher filters the workspace and its sidebar counts. Analytics adds reach by channel and counts followers once per client and channel. Report totals cover posts published in the report month.

## Local workflows

The [runtime map](runtime.md) links each workflow to the code that owns its rules. The [local organization API](local-api.md) describes the available reads and writes.

- When a planned time has passed, select a saved slot or enter a future time. The planner checks for another post on the same destination before saving. Posts on hold stay on hold after a time change. Returning a group of held posts to review checks the entire selection first.

- Use Shared to edit the default photo set. On a channel tab, customize the selection and descriptions or use text only where available. Use shared media removes the override. Only media for the requested versions reaches a reviewer. Choose a saved place or add a first comment on a supported channel. The editor checks each destination’s text and media before submission. Article emphasis uses Markdown. Caption emphasis uses styled Unicode letters and counts toward the platform limit.
- In a sample inbox, review a draft and choose Simulate reply. Add a response inside that conversation to reopen it. Both messages stay in the sample database. No social account receives them.
- Analytics compares posts from the selected month with posts from the previous calendar month. The totals include measurements collected after publication. The report graph shows daily reach within each calendar month. Gaps represent missing data.
- Creating a measured report saves its totals, available comparison, daily reach and top posts. Refresh results replaces those measurements in a draft. The same snapshot keeps delivery totals and monthly commitments stable when the planner changes. **Download PDF** saves the selected measures, top posts when reach is enabled, optional delivery notes and next steps. The print dialog is available under **Report actions**. See [Report sharing](report-sharing.md).
- Under Brand kit, Voice, add phrases to avoid and preferred replacements. Test them in a practice caption, review the current caption in the composer or rewrite an inbox draft. On-device rewriting requires Allow writing suggestions and an installed browser model. The prompt includes up to three published examples from the same client and channel. Team notes stay out of it. These controls never download a model or call a hosted writing service. Review the draft before accepting changes.

Choose **Account** and **Explore six months of work** to open the [agency demo](agency-demo.md) in the same browser. **Return to original sample** switches back. Both samples retain edits independently. New seed records appear in newly created samples. Existing workspaces keep their saved data. Refresh other tabs after switching. Signed-in organizations start empty and have no sample switch.

Use the sidebar client picker to search by name and select with Enter. Escape dismisses it. Use Ctrl+K or Command+K to find accessible posts, conversations, accounts, people, invitations and pages. Select a label to narrow results to posts with that label. Choose a media result to open its folder with the filename in the search field.

Search ranks matches across the full selection. Choose **Next results** or **Previous results** to move through groups of 24. Changing the query returns to the first group. Inbox moves can be undone. The team note shortcut is Ctrl+Enter or Command+Enter. Motion follows the operating system’s reduced motion preference.
