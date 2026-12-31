# Organization access and account connections

## Resume client setup

Use the step names at the top of setup to move between sections. Outstand saves the organization, brand kit or posting target when you leave that step this way. **Skip for now** on the brand kit or first drafts step leaves the saved details unchanged. You can move between steps while composing an invitation. Its recipient and message stay in the open setup session until you close it or reload the page.

Choose the platforms the client needs. **Connect first** lets you choose which sign-in to start when you manage more than one account. The other choices stay selected. You can also create one link for the client and continue drafting.

Returning to the account step restores a pending link when its outstanding platforms match your selection. Connected platforms remain visible in the request. Change the selection to prepare a different request. Revoke unwanted links in Accounts. If the account list fails to refresh, retry before creating another request. For long destination lists, search by name or location. Selections stay checked across searches.

## Sign in and switch organizations

Open [registration](http://127.0.0.1:4137/register). Create an organization and a workspace for its first client, then open **Account** and choose **Organizations and security**. This page lists the organizations and workspaces available to you. Use it to switch organizations, create another one, change your password or sign out other devices.

Better Auth uses D1. Set `BETTER_AUTH_SECRET` and bind `DB`. Outside localhost, set `BETTER_AUTH_URL` to the HTTPS origin without a trailing slash. Configure `RESEND_API_KEY` and `MAIL_FROM` for email verification and password reset. New local accounts can sign in immediately. The local sample is available only while signed out.

## Give someone access

Open **Settings**, then **Members**. Choose **Invite people**, enter the address and choose an organization role or specific workspaces. Copy the link and give it only to the intended person. The invitation form does not send email. The recipient signs in with the invited address and accepts the invitation. Links expire after seven days. Replacing a link revokes the old one. D1 keeps a digest of the token.

| Access | Scope |
| --- | --- |
| Owner | All workspaces and settings, including plan pages and ownership transfer to an organization admin |
| Organization admin | Workspaces, integrations and membership across the organization |
| Workspace admin | One client’s settings, team, posts and connected accounts |
| Editor | That client’s content, scheduling, conversations and reports |
| Contributor | Drafts, requested changes, new media and submission for review |
| Reviewer | Shared posts, public feedback and decisions, shared calendar notes and eligible delivered reports |

The Worker resolves the membership on each request. Changing the active organization, workspace grant or role invalidates writes from stale tabs. Reload those tabs before editing. Members with several workspace grants select one workspace at a time. Removing a grant as a workspace admin leaves grants in other workspaces intact.

Reviewers see the channel versions assigned to them. A request for changes returns the post to the team. Each channel needs the required number of distinct approvals before a post can be scheduled. See [Client review](review-workflow.md) for the local guest flow and scheduling rules. **Show results to reviewers** in the client’s general settings controls visibility of delivered report snapshots.

## Manage connected accounts

In the sample, choose **Google Business** and **Preview locations**. Check the address under each branch name. Press Space to toggle the focused location. **Save** remembers the selection for this workspace without connecting an account. **Cancel** discards the changes.

Each organization can connect accounts for its own workspaces. The [local simulator](simulation.md) ignores provider credentials and stores simulated accounts separately from the connected database.

1. In **Accounts**, select the workspace. Choose **Connect an account**, then **I’ll sign in** and a platform. When only one requested platform is missing, the chooser suggests it. To have the client sign in, use **Ask the client** or **Request access**.
2. After sign-in, select the pages, channels or locations to connect. The Worker retrieves every page of choices and validates the submitted IDs. Check **Needs action** for expired or disconnected accounts.
3. Use the account menu to check health, reconnect, request reconnection, park or reactivate an eligible account, or disconnect. Review the confirmation first. Reactivation can affect billing. Disconnecting can cancel scheduled posts. The Worker tracks the provider job and checks it again when Accounts opens.
4. Under **Blog sites**, connect WordPress, Shopify, Wix or Webflow. Shopify needs the store’s `.myshopify.com` domain. Choose a connected blog or collection to start an article with that destination.

Account rows show the number of posts on hold, or the scheduled count when none are on hold. A post held on several disconnected accounts counts once in the alert. The account menu’s **Request access** action starts a request for that platform.

In the sample organization, **Blog sites** lets you save a site address for each provider. Choose **Edit address** to change it. Saving an address doesn’t authorize publishing. For Shopify, enter a domain such as `your-store.myshopify.com`.

## Request accounts from a client

In **Accounts**, choose **Connect an account**, select the platforms, then choose **Ask the client** and **Continue**. **Request access** goes straight to the request editor. Add or remove platforms, enter an optional email address and write a personal note. Select **Create link** once. Setup uses the same request editor. Use **Add platform** in setup to include a platform without expanding the full list. **Undo** restores the most recent removal. In the account chooser or location picker, press Escape in the search field to clear the filter before closing the dialog.

**Review invitation** opens the React Email template with the sender, recipient, subject and complete message. Check the recipient and choose **Send invitation**. The local Worker captures the email in the organization mailbox. **Review reminder** reuses the link and shows which accounts still need attention. **Copy link** copies one private URL for all requested accounts. Anyone with the link can complete pending sign-ins, so share it only with the intended client.

Email requires a public HTTPS deployment with `BETTER_AUTH_URL` set to its origin, a verified `MAIL_FROM`, `RESEND_API_KEY`, and the organization’s Zernio configuration. Local invitations stay inside the sandbox. The Worker rechecks access, pending accounts and the reviewed version before sending. It records the recipient and time when Resend accepts a message. This does not confirm inbox delivery. Retries use the same [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) for that send. Disable click tracking on the sending domain to keep private links out of tracking redirects.

The client opens the link without an organization login. The checklist explains what access allows and shows the sender and note when provided. **Connect** explains which account to choose. In development, choose Preview connection to complete a simulated authorization. The checklist checks each connection before it marks the account as connected. If a local preview fails, retry the affected platform. Choose **Done for now** to pause, then **Resume** or reopen the same link. Resuming moves keyboard focus to the first account that still needs attention. After all accounts connect, the client can close the page.

Pending links appear in **Accounts**. Use **Preview portal** to see the actual client checklist. **Access requests** shows progress and lets you reuse or revoke a link. Revoking cancels outstanding sign-ins and leaves completed connections in place. After seven days the link expires. **Request a new link** records a request in the organization without revealing private details, sending an email or extending access. An organization admin can then prepare a fresh link.

The Worker signs a random portal ID with the server secret. The URL fragment stays out of request paths. D1 stores the workspace scope, expiration and Zernio invitation references. The portal verifies the signature and scope, then shows only the requested platforms. Rotating the server secret invalidates outstanding URLs.

The app uses the [Zernio v2 contract](https://zernio.com/openapi-v2.json). Account lists refresh on the Accounts screen. Background publishing is simulated. Provider inbox sync is still pending. The automated provider tests simulate responses without authorizing an account, consuming a social login, posting or changing a live profile.
