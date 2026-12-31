# Publishing and recovery

## Publish now

In local development, open an approved post or article and choose **Publish now**. A workspace with approvals off can also publish from the composer. Check each preview and confirm. For an article, choose the immediate option in the publishing dialog first. Cancelling the confirmation leaves the delivery queue untouched.

Outstand checks the current version, access, approval status, account connections, holds and content before delivery. A changed draft needs review again when the workspace requires it. The simulator records one outcome per destination. If only part of the post succeeds, open the publishing results and retry the failed destinations. Successful deliveries keep their receipts. The developer server and the browser may both check progress without sending another copy.

## Running locally

The development server checks the local queue every 15 seconds on loopback. Each pass claims at most 12 jobs.
The scheduled Worker handler uses the same runner in development. No production timer is configured. The
[publishing adapter](provider-requests.md) sends each destination to a simulated Zernio transport. It records
the provider post ID, platform ID and request alongside the delivery. Its URLs use the reserved
`simulation.invalid` host. The runner never opens a social network, sends email or contacts a provider.

Scheduling a sample or signed-in post enqueues local work with its intended time. The REST API uses the same simulator. Read the publication at its returned URL
to inspect each delivery. Stopping the development server leaves pending jobs in storage.

Each claim has a 60-second lease. Workers verify client membership, account state, content and holds before
dispatch. A lost lease requires reconciliation. A late worker cannot overwrite the winning result. Confirmed
retryable failures allow up to five new attempts with exponential delays starting at 30 seconds. An uncertain
result with no reliable lookup requires review.

## Recovering a failed destination

Owners, admins and editors can open **Publishing results** and choose an account with a confirmed failure.
If access expired, an owner or admin can reconnect the account or ask the client for access.

- **Retry** queues the same approved version for that account. Outstand checks the failed attempt and current content again before queuing.
- **Edit caption** or **Edit article** creates a separate post for the failed account. The correction keeps that destination’s media and blog settings. It follows the workspace approval policy and leaves scheduling off. Use **View correction** on the original result to find it again.

Saving a correction closes the failed job in the same transaction. Earlier approvals and published receipts stay with the original post. If a retry wins the race, refresh the result before making another change. Outstand withholds manual actions while an automatic retry is pending or a receipt remains uncertain. Simulate these outcomes with the [worker controls](simulation.md).

## Provider integration design

Part of the [target architecture](architecture.md). The same durable delivery mechanism can support invitations,
inbox replies, recurring report emails and digests. Each feature keeps its own permission and cancellation rules.

## From an approved version to a provider receipt

```mermaid
sequenceDiagram
    participant Caller as UI or automation
    participant App as Application handler
    participant DB as D1
    participant Job as Background handler
    participant Provider as Provider adapter
    Caller->>App: Reserve approved versions for destinations A and B
    App->>App: Check access, votes, holds, time and conflicts
    App->>DB: Commit reservations, audit, receipt and pending work
    DB-->>App: Intent and version
    App-->>Caller: Accepted with destination IDs
    Job->>DB: Claim due A and verify current eligibility
    Job->>Provider: Deliver A with stable attempt identity
    Provider-->>Job: Published with remote ID
    Job->>DB: Record success and pending notification
    Job->>DB: Claim due B and verify current eligibility
    Job->>Provider: Deliver B
    Provider-->>Job: Outcome unknown after timeout
    Job->>DB: Mark B for reconciliation
    Job->>Provider: Look up B or await callback
    Job->>DB: Record confirmed outcome or flag for review
```

## Decision boundaries

- **Content** resolves the exact text, article metadata, media versions and account-specific overrides. A text post
  can have no image. Each effective destination version is immutable.
- **Review** ties a vote to a reviewer, review round and effective version. Final approval can trigger a scheduling
  attempt. If the slot has gone, retain approval and return a scheduling conflict.
- **Scheduling** records intended local time, IANA time zone and resolved instant. Reject nonexistent local times.
  Ask which instant to use for an ambiguous time. Validate all destinations in a bulk move before committing. Reserve
  against concurrent writers. A hold or a material change invalidates pending work for the affected versions.
- **Publishing** treats send now and scheduled delivery alike. Scheduling determines when work becomes due. Choose
  one scheduling authority for a destination. If a provider holds a future job, reconcile or cancel it there before
  allowing replacement. An external provider call already in flight may still succeed after cancellation.
- **Provider adapters** translate the authorized version into a supported social or article payload. Resolve features
  from the connected destination. Keep provider codes, credentials and transient response fields inside the adapter.

## One state machine per destination

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Held: blocked
    Held --> Pending: revalidated
    Pending --> Cancelled: withdrawn or superseded
    Held --> Cancelled: withdrawn or superseded
    Pending --> Sending: claimed and eligible
    Sending --> Published: confirmed receipt
    Sending --> Unknown: timeout or lost worker
    Sending --> Failed: confirmed failure
    Unknown --> Published: found remotely
    Unknown --> Failed: confirmed absent
    Unknown --> NeedsReview: no reliable lookup
    Failed --> Pending: retry permitted
    Published --> [*]
    Cancelled --> [*]
```

Use a durable publication ID for one intentional send. Uniquely identify a delivery by organization, publication ID,
effective version and destination. Keep that identity across retries. A deliberate repost gets a new publication ID.
Store attempt records separately. Aggregate the post summary from its destinations. A successful destination is
terminal even if another fails.

## Failures to design for

| Failure | Expected behavior |
| --- | --- |
| Process stops after accepting work | The transactional outbox retains the pending work. A timer claims due entries even with the organization closed. |
| Two workers receive the same job | A conditional lease and attempt token select one owner. Fence stale writes. Recheck the version, grant, hold and connection at dispatch. |
| Worker dies during send | Treat the outcome as unknown. Use a stable provider idempotency key where supported. Reconcile before sending again. Never assume exactly-once external delivery. |
| Provider rejects one destination | Distinguish permanent errors, rate limits and confirmed transient failures. Respect provider retry timing and cap attempts with backoff. Surface exhausted jobs for review. |
| A callback repeats or arrives late | Verify the source, deduplicate by provider and event ID, resolve the destination from stored mapping and allow only valid state transitions. Never regress a confirmed success. |
| A connection expires | Hold affected destinations, notify the right client and recheck pending work after reconnection. |
| A reminder fires after a decision | Recheck the review and skip the obsolete reminder. Deduplicate recurring work by resource, recipient and occurrence. |

Log intent, correlation ID, destination ID, attempts and sanitized outcome. Monitor overdue jobs, stuck leases,
unknown results, provider failure rates and missing measurement intervals. Keep operational diagnostics separate
from the user-visible audit trail. Support scoped inspection and controlled replay with the original delivery identity.

Exercise the sequence against a simulated provider with a controllable clock. Stop after each durable write and
resume. Verify that replay never reissues A, that an uncertain B waits for evidence and that canceled work stays
canceled. No live account, real email, ad spend or public post is needed.
