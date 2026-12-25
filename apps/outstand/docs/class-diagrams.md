# TypeScript service and class design

Proposed implementation of the [architecture](architecture.md). Solid arrows show a call or reference. A hollow
triangle points to the interface an adapter implements. The names identify TypeScript roles. A stateless policy can
be a pure function. Use a class when it owns state, protects an invariant or binds injected dependencies.

## Reviews and scheduling

```mermaid
classDiagram
  direction TB
  class ReviewDecisionsController {
    +create(Request) Response
  }
  class GuestDecisionController {
    +create(Request) Response
  }
  class DecideReview {
    -ReviewStore rounds
    -DecisionWriter writer
    +execute(Actor, DecisionInput) DecisionReceipt
  }
  class ReviewStore {
    <<interface>>
    +load(WorkspaceScope, ReviewId) ReviewRound
  }
  class DecisionWriter {
    <<interface>>
    +commit(ReviewDecided, Revision, RequestKey) DecisionReceipt
  }
  class ReviewRound {
    -ReviewId id
    -Revision revision
    -VersionSet targets
    -Vote[] votes
    +record(Vote, VersionSet) ReviewDecided
    +remaining() DestinationId[]
  }
  class ApprovalPolicy {
    +evaluate(Vote[], VersionSet, Threshold) ApprovalProgress
  }
  class Vote {
    +ReviewerId reviewer
    +RoundId round
    +VersionSet versions
    +Decision decision
  }
  class ReserveSlots {
    +execute(Actor, SlotBatch) ReservationBatch
  }
  class SlotPolicy {
    +plan(SlotBatch, CalendarFacts, Instant) ReservationPlan
  }
  ReviewDecisionsController --> DecideReview
  GuestDecisionController --> DecideReview
  DecideReview --> ReviewStore
  DecideReview --> DecisionWriter
  DecideReview --> ReviewRound : record
  ReviewRound "1" *-- "0..*" Vote
  ReviewRound --> ApprovalPolicy
  ReviewRoundRepository ..|> ReviewStore
  AtomicDecisionWriter ..|> DecisionWriter
  AtomicDecisionWriter --> OutboxRow : writes with vote
  OutboxRow ..> ScheduleAfterApproval : consumed by
  ScheduleAfterApproval --> ReserveSlots
  ReservationBatchesController --> ReserveSlots
  ReserveSlots --> SlotPolicy
  ReserveSlots --> CalendarReader
  ReserveSlots --> ReservationWriter
  CalendarFactsQuery ..|> CalendarReader
  AtomicReservationWriter ..|> ReservationWriter
```

`ReviewRound.record` rejects a vote for the wrong version. `ApprovalPolicy` counts distinct eligible reviewers
per destination and round. `DecideReview` owns the transaction and checks permission through a scoped actor.
`AtomicDecisionWriter` checks that both the round and the grant still match at commit time. A unique request key
protects repeated submissions. The outbox row carries a review ID and the approved versions.

`ScheduleAfterApproval` ignores decisions that leave votes outstanding. It checks the saved scheduling intent.
A drag, a bulk move and automatic scheduling all call `ReserveSlots`. An occupied slot leaves the approval in
place. A read query can then offer the organization another time. This is a workflow with two separate commits.

## One link and several account connections

```mermaid
classDiagram
  direction TB
  ConnectionRequestsController --> RequestConnections
  RequestConnections --> GrantIssuer
  OpaqueGrantIssuer ..|> GrantIssuer
  RequestConnections --> ConnectionRequestStore
  ConnectionRequestRepository ..|> ConnectionRequestStore
  RequestConnections --> ConnectionRequest
  ConnectionRequest "1" *-- "1..*" ConnectionTarget
  ConnectionTarget "1" *-- "0..*" ConnectionSession
  PortalConnectionsController --> StartConnection
  PortalConnectionsController --> CompleteConnection
  StartConnection --> AccountConnector
  CompleteConnection --> AccountConnector
  CompleteConnection --> ConnectionRequest
  CompleteConnection --> ConnectionStore
  AccountBindingRepository ..|> ConnectionStore
  RemoteAccountConnector ..|> AccountConnector
  RemoteAccountConnector --> ChannelHttpClient
  class ConnectionRequest {
    -WorkspaceId workspaceId
    -Instant expiresAt
    +open(Platform[], Instant) ConnectionRequested
    +link(Target, RemoteAccount) AccountLinked
    +revoke() RequestRevoked
  }
  class AccountConnector {
    <<interface>>
    +start(ProfileId, Platform) RemoteSession
    +options(SessionId) AccountChoice[]
    +complete(SessionId, Selection) RemoteAccount
    +health(AccountId) HealthResult
  }
  class ConnectionStore {
    <<interface>>
    +load(SessionId) Session
    +link(AccountLinked) LinkedAccount
  }
  class ChannelHttpClient {
    +request(ProviderRequest, Decoder) ProviderResult
    +page(ProviderQuery, Cursor) ProviderPage
  }
```

A request for Instagram and Google Business creates two targets and one revocable grant. The email job resolves
the private link only for the intended recipient. Keep a verifier on the request and any temporary delivery material
in restricted storage. The portal displays each target independently. Starting one creates a session bound to the
request, profile and platform. Completing it checks the selected remote account against that binding. Record the
account once and leave the other target open. A failed callback cannot switch organizations by supplying another workspace ID.

## Publishing, receipts and reconciliation

```mermaid
classDiagram
  direction TB
  PublicationsController --> QueuePublication
  QueuePublication --> PublicationReader
  QueuePublication --> PublicationWriter
  EligibleTargetsQuery ..|> PublicationReader
  OutboxPublicationWriter ..|> PublicationWriter
  OutboxPublicationWriter --> OutboxRow
  OutboxRelay --> OutboxRow : claims
  OutboxRelay --> JobQueue
  DurableJobQueue ..|> JobQueue
  DeliveryConsumer --> DispatchDelivery
  DispatchDelivery --> Delivery
  DispatchDelivery --> DeliveryStore
  LeasedDeliveryStore ..|> DeliveryStore
  DispatchDelivery --> Publisher
  SocialPostPublisher ..|> Publisher
  ArticlePublisher ..|> Publisher
  SimulatedPublisher ..|> Publisher
  SocialPostPublisher --> ChannelHttpClient
  ArticlePublisher --> ChannelHttpClient
  DeliveryWebhookController --> ReconcileDelivery
  ReceiptPoller --> ReconcileDelivery
  ReconcileDelivery --> Delivery
  ReconcileDelivery --> EventInbox
  ReconcileDelivery --> ReceiptWriter
  DeduplicatingEventInbox ..|> EventInbox
  AtomicReceiptWriter ..|> ReceiptWriter
  class DeliveryStore {
    <<interface>>
    +claim(DeliveryJob) Claim
    +finish(Claim, DeliveryOutcome) void
  }
  class Publisher {
    <<interface>>
    +send(SendAttempt) ProviderResult
  }
  class Delivery {
    -DeliveryId id
    -VersionId version
    -DestinationId destination
    -DeliveryState state
    +start(Eligibility) SendAttempt
    +settle(ProviderResult) Transition
    +reconcile(DeliveryEvidence) Transition
  }
```

`QueuePublication` resolves each immutable version and commits the publication, destinations and pending jobs.
`OutboxRelay` can run on a timer. It marks an entry handed off only after the queue accepts it. Redelivery is safe
because the consumer claims the destination conditionally. The outbound port is selected by a strategy using the stored destination
kind at dispatch. Re-read that kind with the claim. External calls occur after the claim is durable.

A social adapter translates the approved caption, media references and first comment. An article adapter resolves the
site and blog IDs, title, slug, body and optional cover. Both return the same result vocabulary. A remote job ID
can mean pending. Only a confirmed publication produces a published receipt. A timeout enters reconciliation.
The [delivery protocol](delivery.md) explains recovery.

```ts
type ProviderResult =
  | { kind: "published"; remoteId: string; url?: string }
  | { kind: "pending"; remoteId: string }
  | { kind: "rejected"; reason: RejectionCode; retryAt?: Instant }
  | { kind: "unknown"; correlationId: string }

interface Publisher {
  send(attempt: SendAttempt): Promise<ProviderResult>
}

interface DeliveryStore {
  claim(job: DeliveryJob): Promise<Claim>
  finish(claim: ActiveClaim, outcome: DeliveryOutcome): Promise<void>
}

class DispatchDelivery {
  constructor(
    private readonly store: DeliveryStore,
    private readonly publisher: Publisher
  ) {}

  async execute(job: DeliveryJob): Promise<DeliveryOutcome> {
    const claim = await this.store.claim(job)
    if (claim.kind !== "active") return claim.outcome

    const attempt = claim.delivery.start(claim.eligibility)
    const result = await this.publisher.send(attempt)
    const outcome = claim.delivery.settle(result)
    await this.store.finish(claim, outcome)
    return outcome
  }
}
```

This excerpt shows the dependency boundary. An active claim guarantees dispatch eligibility. A blocked claim
returns a recorded outcome without a provider call. The adapter maps ambiguous transport failures to `unknown`.
If the process stops after the claim, recovery reconciles the externally visible effect before another attempt.
The same class takes a simulated publisher for local acceptance tests.

## Measurement, report rendering and email

```mermaid
classDiagram
  direction LR
  MetricsConsumer --> ImportMetrics
  ImportMetrics --> MetricSource
  RemoteMetricSource ..|> MetricSource
  ImportMetrics --> MetricSeries
  ImportMetrics --> MetricWriter
  CheckpointedMetricWriter ..|> MetricWriter
  ReportRunConsumer --> FreezeReport
  FreezeReport --> ReportFactsReader
  ReportFactsQuery ..|> ReportFactsReader
  FreezeReport --> ReportSnapshot
  FreezeReport --> SnapshotWriter
  AtomicSnapshotWriter ..|> SnapshotWriter
  PortalReportQuery --> ReportSnapshot
  ReportMailConsumer --> SendReport
  SendReport --> ReportDeliveryPolicy
  SendReport --> ReportRenderer
  PdfReportRenderer ..|> ReportRenderer
  SendReport --> Mailer
  SendConnectionInvite --> Mailer
  TransactionalMailer ..|> Mailer
  TransactionalMailer --> MessageTemplates
  class MetricSeries {
    +merge(Observation[]) MetricDelta
  }
  class ReportSnapshot {
    +freeze(Period, ReportFacts) ReportSnapshot
  }
  class ReportRenderer {
    <<interface>>
    +render(ReportSnapshot) PdfAttachment
  }
  class Mailer {
    <<interface>>
    +send(Message, DeliveryId) MailReceipt
  }
```

The source adapter converts provider-specific metrics into observations. The writer commits a measurement page
and its cursor together. The report reader joins only scoped data and carries missing coverage explicitly.
The snapshot writer persists a single immutable revision for one occurrence. The delivery consumer checks the
recipient's current grant before rendering the PDF. A retry reuses the same snapshot and delivery ID. An invitation
uses a different template and authorization policy while sharing the sender adapter.

## Where the rest fits

| Entry and application service | Domain owner | Port and concrete implementation |
| --- | --- | --- |
| Session middleware → ResolveActor | MembershipPolicy | IdentityReader → SessionIdentityReader, AccessReader → WorkspaceGrantQuery |
| ReviewsController → ListReviews | QueueProjection | ReviewReader → ScopedReviewQuery, AccessReader → WorkspaceGrantQuery |
| WorkController → GetWeeklyPlan | GoalPolicy and WeekProjection | WorkReader → WeeklyWorkQuery, Clock → SystemClock or FixedClock |
| PostsController → SaveDraft | Post and EffectiveVersion | PostStore → PostRepository, AssetReader → AssetVersionQuery |
| MediaController → StoreAsset | AssetVersion | BlobStore → ObjectBlobStore, AssetWriter → AssetMetadataWriter |
| BrandImportsController → SuggestBrand | BrandSuggestion | SiteReader → WebsiteExtractor, BrandReader → BrandProfileQuery |
| WritingController → SuggestText | BrandPolicy and usage limit | TextGenerator → BrowserModel or HostedModel. A browser suggestion still needs SaveDraft. |
| ReplyConsumer → SendReply | Conversation and PublicReply | ThreadStore → ConversationRepository, ReplyGateway → RemoteReplyGateway |
| BillingWebhookController → ApplySubscription | EntitlementPolicy | PlanCatalog → ProviderPriceMap, SubscriptionStore → SubscriptionRepository |
| BoostsController → AuthorizeBoost | SpendApproval and Budget | BudgetStore → BudgetReservationStore, BoostGateway → provider-specific adapter only after explicit authorization |
| DigestConsumer → SendDigest | NotificationPolicy | PreferenceReader → RecipientPreferencesQuery, Mailer → TransactionalMailer |
| SupportController → SubmitFeedback | SubmissionConsent | SupportOutbox → SupportSubmissionOutbox |
| MCP tool or automation adapter → named handler | Same resource and scope policies as HTTP | CredentialReader → scoped token adapter. No independent mutation route. |

## Dependency wiring

The [wiring example](adapter-wiring.md) shows provider selection and replacement in detail. The Worker bootstrap constructs each adapter once per applicable binding and injects narrow interfaces into the
corresponding service. The HTTP and job entry points receive only their handlers. Keep permission resolution
and request logging outside the domain. Carry the authenticated actor into every operation. Use a single transport
client per vendor for authentication, timeouts, pagination and decoding. The connector, publisher, metrics source
and reply gateway own distinct translations and failure classifications.

An adapter is worth its cost where a dependency has its own protocol, lifecycle or failure mode. A one-line date
formatter needs no interface. Avoid a generic base controller, service locator, universal repository or generic
event hierarchy. A new presentation can replace the entire React tree by implementing the [REST contract](application-api.md).
