# Outstand desktop functionality

This inventory compares the implementation with the [release features](feature-spec.md) and [access model](plans-and-access.md). It separates actions that save in D1 from actions that reach clients or connected services. See [organization access and account connections](organization-access.md) for the signed-in workflows.

## Try a local client workflow

The [agency demo](agency-demo.md) links six months of post revisions, approvals, conversations and paid and organic results to client reports. Media and conversation lists display up to 24 records per page. Search applies across the full selection. The [settings guide](settings.md) explains which changes persist in the sample.

## Complete the first real client workflow

| Area | Works today | Still to implement |
| --- | --- | --- |
| Sign-in and access | Better Auth handles sign-up, sessions, passwords, verification and recovery. D1 stores organizations, workspace grants and seven-day email-bound invitations. Owners can transfer ownership to another admin. | Configure the production email sender and verify delivery. Invitations currently use a link copied by the inviter. |
| Client accounts | An organization or workspace admin can connect simulated accounts locally, request multiple platforms with one revocable client portal link, preview and send invitations and reminders to the local mailbox, select multiple destinations, check health, reconnect, park, reactivate and track disconnection. | Verify inbox delivery from the public deployment. Complete a live authorization and disconnect test on an approved test profile. Check plan eligibility and network-specific restrictions. |
| Composer | [Recover drafts and reopen individual records](drafts.md). [Edit text and media](composer.md), validate channel versions and first comments, tag Instagram places by Page ID and look up TikTok Business places locally. Trim, crop and export a WebM clip or reuse it in a post. | Verify platform checks and place search against approved test accounts. |
| Client sign-off | [Client review](review-workflow.md) covers named internal steps, revision comparisons, discussion threads, automatic local reminders, account and label rules, deadlines, audited admin exceptions, member-only review and guest links. Test failed invitations and retries through the local inbox. | Verify recipient identity and delivery through a real mail service. |
| Scheduling | Reschedule a selection with the keyboard or by dragging. Check conflicts, reserve each destination and schedule after final approval. Analytics suggests posting windows from prior results. | Validate time suggestions with live engagement data. |
| Immediate and scheduled publishing | [Publish now](delivery.md) checks approvals and confirms simulated delivery of posts and articles. The [provider adapter](provider-requests.md) submits channel-specific requests to a local transport. It checks receipts, reconciles lost responses, retries individual failures and captures opted-in failure alerts. A [destination correction](delivery.md) starts a fresh review for one failed account. | Host prepared media, enable live provider transport and verify remote results on a dedicated test profile. |
| Blog publishing | Select a blog, format an article and add optional cover art, tags, an excerpt and supported SEO fields. Local categories organize drafts. The simulator returns an article URL when publication succeeds. | Verify live site permissions, field mappings and canonical URLs. |
| Production | The Worker and D1 run locally. The repository checks for conflicting saves. | Configure the production database, application URL, credentials and access policy. Test permissions, recovery, job retries, monitoring and deployment with a dedicated test client. |

A useful first acceptance test is to connect two test accounts, send a real review link, approve one version, schedule it, then confirm the two published URLs. Force one destination to fail and check that retrying leaves the successful post alone.

## Close the loop after publishing

| Area | Works today | Still to implement |
| --- | --- | --- |
| Inbox | Search, filter and manage stored conversations. The sandbox accepts provider response pages, routes comments and direct messages, queues replies and stores account-bound receipts. | Subscribe to live events and reconcile downstream delivery status. |
| Boosts | [Simulate boosts](boosts.md) with client ad accounts, budget reservations, approval, cancellation and paid results. | Authorize real accounts and verify provider spend and attribution before enabling live ads. |
| Analytics | [Analytics](analytics.md) measures coverage and suggests posting times. The sandbox reads historical results for simulated publications and refreshes them hourly. It also supports dated file imports. | Enable authenticated provider polling and verify paid reach and platform coverage. |
| Reports | [Reports](report-sharing.md) support monthly snapshots, read-only links and PDF downloads. The local worker prepares recurring reports, attaches PDFs to individual test messages and records deliveries and retries. | Configure a hosted PDF renderer, deliver through a mail provider and track bounces. |
| Alerts and history | Workspace activity generates in-app alerts. The local worker captures reminders and daily or weekly digests for enabled events. The audit log records the actor, time and change. Filters apply to CSV downloads. | Deliver notifications through live email or connected chat. |

## Finish the rest of the desktop release

- **Planning and search** — Today shows work across clients. Planner supports account and label filters, bulk edits and CSV export. Search includes people, invitations and accounts. It ranks all accessible matches and shows 24 at a time.
- **Brand and media** — Website setup suggests a logo, palette, tone and writing guidance. [Media and templates](media-uploads.md) support bulk moves, tags, upload retries, reusable copy, locked brand graphics and MP4 and WebM playback. Cloud library sync remains open.
- **Writing and automation** — The brand kit, composer and reply editor can check preferred wording locally. Rewrites and shortening require an installed browser model and the client’s writing setting. Translation, automatic alt text, hosted providers, suggested replies and conditional auto-replies still need work.
- **Commercial features** — Checkout, plan limits, upgrades and downgrades, invoices, pause and cancellation, and the corresponding data retention rules.
- **Integrations and support** — Permission-scoped API access, MCP, Zapier, Make, n8n and submission of privately saved feedback or bug reports.

## Deliberately deferred

Migration from other tools, assignment to teammates, mobile and tablet layouts, full ad campaign management, image generation and custom report building are outside this desktop pass.

## Evidence and limits

See [local setup and checks](implementation.md), the [Worker API](../src/api.server.ts), [organization repository](../src/adapters/server/organizationRepository.server.ts), [provider connection handler](../src/adapters/server/accountConnections.server.ts), [site import](../src/adapters/server/websiteImport.server.ts) and [sample data](../src/adapters/server/seed.server.ts). Provider connections and imports require credentials. This review did not authorize any external account, publish content, spend money or send messages.
