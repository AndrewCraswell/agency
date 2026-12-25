# Target architecture

Outstand should survive a full UI replacement. An organization owner can schedule the same approved version from a new
planner, an automation or an API client. Each caller supplies intent. One application operation makes the decision.
The UI can change navigation, layout, gestures, wording and local state without owning a single business transition.

This is a proposal. The [class diagrams](class-diagrams.md), [application API](application-api.md) and [delivery protocol](delivery.md) describe the
contracts to build. The [functionality inventory](functionality.md) tracks shipped behavior separately.

## One application with explicit boundaries

Start with a modular monolith in one Cloudflare Worker, a shared D1 database and separate request and background
entry points. Keep one owner for each business fact. Modules can ship together and commit related changes together.
Split deployment only if throughput, fault isolation or independent operation justifies the extra coordination.

The arrows below show **source dependencies**. The outer adapters implement interfaces defined by the use cases.
At runtime a handler calls those interfaces. Only the bootstrap code knows which implementations to supply.

```mermaid
flowchart TB
    UI["React organization or replacement UI"] --> C["Operation contracts and result types"]
    Portal["Client portals"] --> C
    HTTP["HTTP and identity adapters"] --> C
    HTTP --> A["Application handlers"]
    Jobs["Timers, queues and callbacks"] --> A
    Bots["API and MCP adapters"] --> A
    A --> C
    A --> D["Pure domain rules and transitions"]
    A --> P["Required ports"]
    Store["D1 and object storage adapters"] -. implement .-> P
    Provider["Social, email and model adapters"] -. implement .-> P
    P --> D
```

- **Presentation** owns selection, keyboard movement, unsaved form values, preview layout and animation. It can
  suggest a correction immediately. The server decides what can be saved, approved, scheduled or sent.
- **Transport** decodes and validates inputs, authenticates a caller and maps results to a protocol. It has no
  approval thresholds or scheduling decisions. An internal job calls a handler directly.
- **Application** loads scoped facts, calls policies, coordinates a single user intent and commits the outcome.
  An operation owns its transaction. Other modules expose small public functions or data contracts.
- **Domain** owns business vocabulary and invariants. Inputs include explicit time and relevant facts.
  No React, route IDs, cookies, SQL, provider types, network access or system clock.
- **Adapters** translate storage and vendor formats. A provider error becomes a typed outcome the caller can act on.
  Use plain functions and constructor arguments for dependency injection. A container adds little here.

## Who owns each decision

These are responsibility boundaries. Related responsibilities can share a folder. Jobs, audit and external
entry points support the business modules. They do not decide which posts are publishable.

| Owner | Authoritative facts and decisions | Pattern and reason |
| --- | --- | --- |
| Identity and access | Organizations, membership, invitations, workspace grants and allowed actions | A policy evaluates the actor and resource. A scoped capability limits guest access to a purpose, workspace, resource and lifetime. |
| Workspaces and brand | Client profile, brand instructions, templates and weekly targets | A repository saves the profile. Website extraction returns a suggestion for a user to accept. |
| Connections | Account identity, site, capabilities, health and one revocable request for multiple destinations | A provider adapter maps external accounts to stable destination IDs. Each connection attempt has its own state. |
| Media | Asset ownership, versions, transformations and source attribution | A storage port isolates bytes. Posts reference stable asset versions, so edits cannot change an approved image. |
| Content | Post identity, revisions, social copy, articles and channel overrides | A post aggregate controls edits. Resolve the effective version once per destination, including text without media. |
| Reviews | Review rounds, deadlines, votes, comments, thresholds and overrides | An explicit state machine and a policy keep valid votes for unchanged versions and reject stale votes. |
| Scheduling | Local intent, time zone, holds, conflicts and reservations | A shared slot policy evaluates one move or a complete batch. A clock supplies the current instant. |
| Publishing | A publication intent, destination attempts, provider receipts and reconciliation | Use a transactional outbox and idempotent handlers. Track each destination independently. |
| Worklists and search | Read-only summaries of authorized data, counts, next actions and cursors | Read projections serve Today, queue, planner and search. They own no mutable post status. |
| Inbox | Thread identity, public replies, drafts, private notes and resolution | A thread owns visibility rules. An explicit reply command is the only route to outgoing delivery. |
| Analytics | Observations, source coverage, freshness and metric definitions | Deduplicate source records and aggregate by metric semantics. A follower count is a snapshot, reach may be additive. |
| Reports | Period, frozen values, edits, visibility, recurring runs and revocation | Snapshot approved data once. HTML, shared views and PDF render the same revision through adapters. |
| Notifications | Recipient preferences, reminders, digests and delivery receipts | Event handlers schedule work. Recheck access and relevance before sending a reminder. |
| Audit | Actor, intent, target, outcome and correlation ID | Append a redacted record with the accepted change. Analytics and alerts can be rebuilt independently. |
| Writing and automation | Brand constraints, consent, usage and proposed replies or edits | Use a strategy when browser and hosted models differ. Suggestions enter the normal edit or reply path. |
| Jobs and recovery | Due times, leases, attempts and intervention | A durable queue executes work while browsers are closed. Each handler rechecks its own business conditions. |
| Billing | Plans, capacity, usage reservations, invoices, cancellation and retention | An entitlement policy checks capacity. An adapter maps payment events to internal facts. |
| Boosts | Explicit spend approval, currency, limits and paid results | A separate authorization and budget reservation prevent a post approval from authorizing spend. |
| External integrations | API credentials, scopes, webhook subscriptions and automation clients | API, MCP and automation are inbound adapters to the same named use cases. Restrict each to its granted operations. |
| Support | Consented feedback, attachments and submission state | A simple command and delivery adapter suffice. A saved draft stays private until submission. |

## Keep rules local and reusable

Organize by capability, with adjacent domain rules, use cases, contracts and ports. For example,
`reviews/decide.ts` coordinates the operation and `reviews/policy.ts` evaluates votes. A D1 adapter implements
the review store. A React component knows only the review contract and display model. Put policy tests beside the
rules. Keep shared code limited to concepts with the same meaning, such as tenant identifiers and typed outcomes.

A command loads only its consistency boundary. A read query can join across owners through explicit read models.
A weekly summary, compact queue and detailed planner can have different response shapes. All three use the same
review eligibility, destination resolution and goal rules. An aggregate protects facts that must change together.
Use plain records for everything else. Start with direct queries against the write database. Introduce cached
projections only after measuring a bottleneck.

Use a strategy for meaningfully different algorithms, such as article and social payload preparation. Use data for
simple limits and channel flags. Use a finite list of states and pure transition functions before adopting a library.
Avoid generic CRUD repositories, global service locators, an event bus for synchronous decisions, event sourcing
and a separate service per screen.

## How to prove the boundary

1. Start with review decisions. Run one handler in a test without React, HTTP, D1 or a live provider. Exercise the
   same contract through organization and guest adapters with separate scopes. Remove any second write path for decisions.
2. Give Today, approval queue and planner bounded queries. Test that different presentations of the same scope,
   filters and date range agree on underlying facts. Replace the three renderers without changing domain tests.
3. Move edits and reservations behind commands. Verify concurrent changes against a real local repository and
   reject stale or overlapping writes. Stop accepting organization replacement for each transferred resource.
4. Add delivery with a fake clock and simulated providers. Prove retries and recovery before enabling any real
   send. Add inbox, reports and notifications through the same delivery infrastructure.
5. Enforce import direction at module boundaries. Run contract tests against each adapter. Retire the broad
   organization write endpoint when the last command takes ownership. Maintain one authoritative path per action.
