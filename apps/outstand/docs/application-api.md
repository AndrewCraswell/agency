# Application API

Part of the [target architecture](architecture.md). These contracts describe the intended boundary. The [OpenAPI 3.1 contract](openapi.yaml)
defines the organization resource paths, payloads, validators, response headers and errors. The example host uses the
reserved .invalid domain. There is no live service behind it. Guest entry points and vendor callbacks use
separate authentication adapters. Their handlers share the same application operations.

## Three ways to use the same operation

```mermaid
flowchart LR
    S[Organization] --> M[Session adapter]
    G[Client portal] --> L[Link adapter]
    B[Automation] --> K[Credential adapter]
    M --> H[Decide review]
    L --> H
    K --> H
    H --> A[Access policy]
    H --> R[Review policy]
    H --> W[Conditional commit]
    W --> U[Result with new version]
    W --> O[Recorded event]
    O --> N[Reminder or scheduling handler]
```

A session, a verified guest grant or a service credential establishes a principal. The adapter resolves its organization
and scope. An automation may call this operation only when explicitly allowed and acting for an eligible reviewer.
A user-supplied organization ID is a routing hint. The handler authorizes the resource in its actual organization, including
each requested destination. Queries apply the same scope before counting, searching or paginating. A link for
connecting accounts cannot read a report or approve a post.

## Resource model

Every route below is relative to `/api/organizations/{organizationId}`. The authorized organization comes from the intersection of
that path and the verified caller's grants. A collection is plural. A child belongs in the path when its parent
defines its identity or authorization. Use a query parameter for an optional filter. Public operation names in
the contract identify handlers for generated clients. They are independent of URL structure.

| Resource | Methods | Contract |
| --- | --- | --- |
| `/weekly-plans/{weekStart}` | GET | Week bounds, organization time zone, per-workspace goals, planned and held counts. Filter by workspaceId. |
| `/posts` | GET | Scope by from, until and optional workspaceId. The same range feeds planner views and exports. |
| `/posts/{postId}` | GET, PATCH | Fetch the current representation or edit permitted fields with a strong validator. |
| `/reviews` | GET | Filter by queue and accountId. All counts use the same scope and account filter as the rows. |
| `/reviews/{reviewId}` | GET | Read the review revision and effective versions for each destination. |
| `/reviews/{reviewId}/decisions` | POST | Create an immutable, version-specific decision. Retrieve its receipt at the returned Location. |
| `/workspaces/{workspaceId}/connection-requests` | POST | Create one request for several platforms with a policy-defined expiration. |
| `/connection-requests/{requestId}` | GET, DELETE | Inspect progress or revoke access. Existing connections survive revocation. |
| `/reservation-batches` | POST | Reserve one or many slots in a single commit. Retrieve resolved instants at the returned Location. |
| `/publications` | POST | Create one publication and its pending deliveries. Poll the returned publication URI for per-destination results. |
| `/deliveries/{deliveryId}/attempts` | POST | Create one retry attempt for a confirmed retryable failure. Retrieve its status at the returned Location. |
| `/reports/{reportId}/snapshots/{revision}` | GET | Read frozen values, coverage and client-visible sections. |
| `/reports/{reportId}/shares` | POST | Create access to a specific snapshot. GET or DELETE the individual share at the returned Location. |

A GET has no requested side effects. Opening a report never starts a report run or sends an email. Record an
explicit read receipt separately if product behavior needs it. DELETE revokes the named grant. Repeating it
leaves access revoked even if a later call returns 404.

Use a half-open date range in the organization time zone. Use a stable sort tuple with ID as a tie-breaker and an opaque
cursor scoped to the filters and caller. A page defaults to 25 items and caps at 100. Return a `next` URI when
another page exists. A caller follows that link without constructing cursor values. Keep private notes, provider
tokens and guest secrets out of client projections. Private responses use `Cache-Control: private, no-store`.

## Conditional edits and new resources

A post GET returns a strong ETag for the selected representation. A PATCH on **the same URI** requires that tag.
The server applies the whole [JSON Merge Patch](https://www.rfc-editor.org/rfc/rfc7396.html) atomically and
returns 200 with the updated representation and a new tag. Omitted fields stay unchanged. Arrays replace the
previous list. Use an empty asset list to make an eligible post text-only. Reject attempts to delete required
fields or set approval state directly.

```http
PATCH /api/organizations/organization_3/posts/post_9 HTTP/1.1
Host: outstand.invalid
Authorization: Bearer example
If-Match: "post_9_rev_4"
Content-Type: application/merge-patch+json

{"title":"New summer hours","assetIds":[]}
```

A decision POST targets a collection. The expected **parent** revision belongs in the command payload.
Using the parent ETag as an If-Match condition on the children would check the wrong resource.
The handler verifies the review revision and each destination version under the same commit guard.

```http
POST /api/organizations/organization_3/reviews/review_8/decisions HTTP/1.1
Host: outstand.invalid
Authorization: Bearer example
Idempotency-Key: vote_431
Content-Type: application/json

{
  "expectedReviewRevision": 12,
  "decision": "approve",
  "targets": [
    { "destinationId": "instagram_1", "contentVersion": "post_9_ig_4" },
    { "destinationId": "site_2", "contentVersion": "post_9_article_2" }
  ]
}
```

```http
HTTP/1.1 201 Created
Location: /api/organizations/organization_3/reviews/review_8/decisions/decision_51
Content-Type: application/json
Cache-Control: private, no-store

{
  "id": "decision_51",
  "reviewId": "review_8",
  "reviewRevision": 13,
  "decision": "approve",
  "accepted": ["instagram_1", "site_2"],
  "remaining": [],
  "nextAction": "select_time"
}
```

POST returns 201 when a durable resource now exists, even if its delivery state is pending. Reserve 202 for work
accepted before resource creation finishes, with a status monitor. The current operations create their resources before responding.
A successful revocation returns 204 with an empty body.

## Handling conflicts and retries

1. Validate the transport shape. Resolve the principal and scope. Recheck authorization even for a replay.
2. For POST, require an application-defined Idempotency-Key. Scope the request key to the organization, actor and operation. Compare the full intent including the target IDs
   and original expected revision. Return the stored result for an identical accepted request before checking for a
   new version. Reject key reuse with different input.
3. Load authoritative records, check the precondition and run the policy. Reject the whole decision if any
   reviewed target changed. Preserve votes for unchanged destinations when other versions are edited.
4. Commit with a conditional version check, verifying the grant is still valid. Persist state, audit record,
   idempotency receipt and any pending events together. A failed condition writes none of them. Concurrent
   duplicates return the winning receipt. Keep external calls outside the commit.
5. Return a typed result. A queued response means accepted for processing. Look up the final outcome by ID.
   Keep drafts editable on conflict and let the caller reload the changed record.

Return [Problem Details](https://www.rfc-editor.org/rfc/rfc9457.html) with a stable type URI and safe,
machine-readable extensions. Clients can translate the code. Keep drafts editable on a conflict.

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json
Cache-Control: private, no-store

{
  "type": "/problems/stale-review",
  "title": "The review changed",
  "status": 409,
  "code": "stale_review",
  "currentVersion": 14,
  "retryable": false
}
```

Distinguish a missing required [precondition, 428](https://www.rfc-editor.org/rfc/rfc6585.html#section-3), from
a failed [If-Match, 412](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1). Return 409 for a conflicting
slot, state, parent revision or reused key. Use 400 for malformed input, 415 for the wrong media type and 422
for invalid field values. Use 401 with a challenge for missing credentials, 403 for a denied visible operation
and 404 for resources outside the caller's visible scope. When rate-limited or temporarily unavailable, include
Retry-After with 429 or 503. See [HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110.html) and
[PATCH semantics](https://www.rfc-editor.org/rfc/rfc5789.html).

## Contract checks

Test a permitted decision, a revoked guest link, cross-workspace access, a duplicate click, a changed payload with the
same key, a concurrent edit and a partial destination change. A denied request produces no votes or outbound jobs.
Test query counts and cursors with two organizations and overlapping client names. Test that changing the visual layout
requires no change to the command, its authorization or its persistence contract.
