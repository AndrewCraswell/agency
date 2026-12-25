# Local organization API

An organization manages a workspace for each client. See [organization access and the schema](inspection.md) for how users, memberships and workspaces relate.
Open the [API reference](http://localhost:4137/dev/api) to inspect requests and responses without submitting them.

Use the local Worker on port 4137 with the same browser session as the desktop. A signed-in organization uses the organization ID from
its active session for the organization path segment (`session.organizationId`). A local sample uses `sample` and the private sample cookie.
The [resource controller](../src/adapters/server/organizationRoutes.server.ts) verifies the path against the authenticated
scope. A guest grant has a separate entry point. Cross-organization resource lookups return 404.

## Read models and draft editing

Paths below are relative to `/api/organizations/{organizationId}`. The [OpenAPI contract](openapi.yaml) defines the local resource operations.
Use a same-origin session with `X-Outstand-Scope` on writes or send a scoped bearer token. A signed-in session can
POST to `/api/organization-tokens` with its scope to receive a local one-hour token. The Worker checks the active membership
on every use. Signing out revokes tokens for that session. Keep the token out of URLs and logs.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/weekly-plans/{weekStart}?workspaceId=…` | Read seven calendar days starting at the supplied ISO date. The optional workspace filter limits goals, planned counts and holds. Mixed zones use workspace-local calendar dates. |
| GET | `/posts?from=…&until=…&workspaceId=…` | Read dated posts in a half-open date range. The optional workspace filter is applied before paging. |
| GET | `/posts/{postId}` | Read the post and its current ETag. Targets only include resolved accounts. |
| PATCH | `/posts/{postId}` | Update a draft with a JSON merge patch, a matching If-Match value, and the same session scope. |
| GET | `/reviews?queue=…&accountId=…` | Read visible reviews and queue counts. Both filters are optional. |
| GET | `/reviews/{reviewId}` | Read one visible review from its list ID. |

The post and review lists accept a limit of 1 to 100 and return a relative next link. Follow the returned URL.
Cursors bind the caller, query and ordered result IDs. Unrelated edits leave them valid. Reads are private and uncached. The resource routes
use JSON problem details for validation and precondition errors.

Draft edits accept title, body and assetIds. Omit a field to leave it alone. An empty asset list clears shared
images. The list replaces the shared selection as a whole and only accepts this client's images. Use the composer
for video and channel-specific media. Send `application/merge-patch+json`. Missing preconditions return 428, a
stale version returns 412, and editing a post outside Draft returns 409. An invalid field or foreign image returns 422.
The ETag describes the selected post representation. A change elsewhere in the organization leaves this tag valid.
When a delivery exists, eligible callers can follow the related publication URI in the post's Link header.
Withdrawing a scheduled post or replacing its content cancels pending work and releases unused slots. Published
receipts remain available.

## Creating and revoking resources

Send a unique `Idempotency-Key` with each POST below. Repeating the same request with the same key returns the
original 201 response. Reusing a key for another intent in that operation returns 409. Follow the Location header
for the current representation. Reads and replays check the caller's current access.

| POST path | Result | Follow-up |
| --- | --- | --- |
| `/reviews/{reviewId}/decisions` | Vote on the exact targets and review revision returned by GET. A change request requires a comment. | GET the decision receipt. |
| `/workspaces/{workspaceId}/connection-requests` | Store a seven-day checklist using platform IDs such as `instagram` and `googlebusiness`. | GET or DELETE `/connection-requests/{requestId}`. Status follows the client's account records. Open the returned private portalUrl to simulate each authorization. The desktop and API share the request and revocation state. |
| `/reservation-batches` | Reserve all slots in a single transaction. Use IANA zones and include a numeric offset to resolve repeated times. | GET the batch by ID for resolved UTC instants. |
| `/publications` | Queue one job per approved destination, optionally using a reservation batch. | GET the publication by ID for each simulated result. |
| `/deliveries/{deliveryId}/attempts` | With an empty body, request another attempt after a confirmed failure and its retry delay. Use `If-Match` with the quoted failed attempt ID to pin the retry to the failure you saw. | GET the attempt by ID. |
| `/posts/{postId}/corrections` | Supply `channel`, `revision`, `attempt` and the corrected `body`. Articles can include a new `title`. Read the attempt ID from the publication’s `latestAttempt` URL. Only seeded sample history without a delivery job omits the attempt. | GET the new post at the returned Location. It targets one account, follows the workspace approval policy and has no scheduled time. |
| `/reports/{reportId}/shares` | Grant access to a frozen report revision. | GET or DELETE the share by ID. The desktop report link uses the same grant. |

Read `/reports/{reportId}/snapshots/{revision}` for the frozen client copy. Revisions start at 1. Reports and
their client-visible settings create snapshots on save. A share continues to serve the selected revision after
the author edits the report. A successful DELETE returns 204.

## Schedules and history

Read any creation collection above with GET to page through visible resources. The same paging controls apply to workspaces, accounts, media, reports, conversations, metrics and alerts. Each delivery includes its latest attempt link and history URL. GET a publication or reservation batch to obtain its ETag. Supply that value in If-Match to DELETE unclaimed reservations, cancel an unsent publication or PATCH a publication with a new localTime, zone and optional offset. A successful edit returns 204. Changing a planner schedule also moves its reserved slots.

## Desktop session

GET `/api/organization` loads the desktop projection and current revision. PATCH the relevant collection under `/api/organizations/{organizationId}` using that quoted revision in If-Match. A collection body can prepend, append, replace or remove records. Profile fields and preferences are keyed by name. A multi-collection edit uses one PATCH to the organization with a property per affected collection. This preserves atomic onboarding and multi-resource edits. The server checks individual resource versions, rejects overlapping edits with 412, and keeps unrelated changes. Audit entries and signed-in provider accounts stay server-managed.

The desktop and guest review handlers share the approval policy and write decision history. The [local worker](simulation.md) handles queued delivery, account health, reminders and scheduled report drafts.
