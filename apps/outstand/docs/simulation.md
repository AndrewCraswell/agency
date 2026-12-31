# Local simulation

Run `pnpm exec vp dev` in the app and open [Outstand](http://127.0.0.1:4137). Vite uses `.cloudflare/sandbox` for its local database. This leaves the connected database in `.cloudflare/state` untouched. Sign up with an example.test address to create a test organization, or open Today while signed out to see the sample. Keep the same hostname for the session and its private links.

The development Worker only accepts loopback traffic. It replaces provider, mail and website credentials before constructing adapters. No social login, website scrape, real publication, card charge or external email is needed. Sign-in uses Better Auth and the local database. The simulator gives each workspace its own provider profile. **Connect** creates a local account. **Ask the client** creates one signed link for the requested platforms. The client can preview each authorization independently. Invites expire after seven days. Revocation immediately blocks the link and unused steps.

## Controls

Use the browser session of a local organization owner. Requests under `/api/local/` require `X-Outstand-Local` set to `simulate` for the controls below. Include a matching Origin, the active `X-Outstand-Scope` from the desktop and JSON content type for writes. The authorization step has a separate one-use grant and requires a matching Origin.

| Request | Result |
| --- | --- |
| GET `/api/local/mail` | Read up to 100 captured messages, including private invitations, review codes, reminders, digests and report copies. The sample can read its own inbox. |
| GET `/api/local/observations` | Inspect the latest 100 measurements. The newest observation per account contributes to each channel total. |
| GET `/api/local/deliveries?post={id}` | Check the frozen destination, submitted request, state, retries and provider IDs. |
| POST `/api/local/inbox` | Import a [provider response](provider-requests.md) for a connected test account. |
| GET `/api/local/replies` | Inspect the most recent 100 provider reply receipts for this organization. |
| POST `/api/local/deliveries/{id}/faults` | Set one pending delivery’s `outcome` to `retry`, `reject` or `timeout`. A timeout records the receipt before losing the response. |
| GET `/api/local/jobs` | Read the last 100 jobs for this organization, including retry count, next eligible time and terminal failures. |
| POST `/api/local/events` | Queue a `health`, `billing`, `message` or `metrics` event. Messages use an account, thread and sequence. Measurements use an account, post and observation time. Reusing a key with different content returns 409. |
| POST `/api/local/jobs/{id}/replays` | Requeue a dead job in the current organization. Completed jobs stay complete. |
| POST `/api/local/delivery-runs` | Run the same local processing cycle as the development timer. This control runs across the sandbox and also works without a login. |

A health event has `topic` set to `health`, an `accountId` from the accounts list, a positive integer `sequence`, and a `state` of `connected`, `parked` or `disconnected`. Use the last state to exercise reconnect. A billing event has `topic` set to `billing`, a positive integer `sequence`, a `plan` of `Starter`, `Pro` or `Cancelled` and a `result` of `paid` or `declined`. Only a successful event changes the local plan. Reusing an event sequence with different content returns 409.

For a comment or direct message, use `topic` set to `message`. Include the workspace and account IDs, a stable `thread`, a positive `sequence`, the sender’s `name`, `body`, UTC timestamp `at` and `kind` set to `Comment` or `Direct message`. Link a comment to a published `post` on that account. Unsupported message types return 422. A reply queued before a follow-up arrives leaves the new message open.

For measurements, use `topic` set to `metrics`. Include `workspaceId`, `accountId`, the published `post` ID, `channel`, a UTC `observedAt` timestamp, counts for `engagements`, `clicks` and `followers`, and a `dailyReach` object keyed by calendar date. Each observation replaces the previous totals for that account and post. Older observations stay in history. [The signed-in test](../tests/simulation.test.mjs) includes both event formats.

## Processing

The timer continues while the local server is running, even with the browser closed. The outbox and the business write commit together. Workers claim time-limited leases and commit their effects with an acknowledgment. Failed jobs back off and become eligible for manual replay after five attempts. Uncertain publications go through receipt lookup before another attempt. Each destination has a separate attempt history. The worker also checks reminders, recurring report drafts and account health.

The planner interprets wall times in the workspace zone. Missing and ambiguous local times require correction. The reservation API accepts an explicit offset for a repeated hour. A schedule with missing destinations waits for accounts. If the time passes before it can resolve them, the post goes on hold. Automatic publishing requires the intended content, a valid approval, an active account, and a publisher with current access. The simulator records delivery URLs under `simulation.invalid`.

[Integration tests](../tests/simulation.test.mjs) exercise organization isolation, invitation capture, reconnect, cancellations, stale events, lease expiry and replay. [Delivery tests](../tests/dispatch.test.mjs) cover ambiguous outcomes and retry safety.

## Run an agency month

From the app folder, run `node --test tests/agencyMonth.test.mjs tests/dispatch.test.mjs`. These tests use an isolated SQLite database, simulated receipts and a controlled clock. Two clients rotate through 30 days of publication. Two editors sign off, two deliveries fail and recover, six conversations receive replies and the local mailbox captures separate monthly reports. Only one client runs a boost.

A failed account check holds a delivery. After a possible send the worker only checks receipts, even if the provider is unreachable for days. An inconclusive response that needs a human decision stays in review. A late worker cannot overwrite a newer receipt.
