# Replaceable adapters

The [class diagrams](class-diagrams.md) use names that describe behavior. Only the bootstrap and private integration
modules need to know the configured product. A deployment binding can change without renaming application types,
changing a callback URL or updating a client. This is a target design.

## Where the choice lives

```mermaid
classDiagram
  direction TB
  class CompositionRoot {
    +buildDeliveryConsumer(RuntimeBindings) DeliveryConsumer
  }
  class DeliveryConsumer {
    +handle(DeliveryJob) void
  }
  class DispatchDelivery {
    -DeliveryStore store
    -Publisher publisher
    +execute(DeliveryJob) DeliveryOutcome
  }
  class DeliveryStore {
    <<interface>>
    +claim(DeliveryJob) Claim
    +finish(ActiveClaim, DeliveryOutcome) void
  }
  class Publisher {
    <<interface>>
    +send(SendAttempt) ProviderResult
  }
  class DestinationPublisher {
    -Publisher social
    -Publisher article
    +send(SendAttempt) ProviderResult
  }
  class ChannelTransport {
    <<interface>>
    +request(ProviderRequest) ProviderResponse
  }
  CompositionRoot ..> DeliveryConsumer : constructs
  CompositionRoot ..> LeasedDeliveryStore : constructs
  CompositionRoot ..> DestinationPublisher : constructs
  DeliveryConsumer --> DispatchDelivery
  DispatchDelivery --> DeliveryStore
  DispatchDelivery --> Publisher
  LeasedDeliveryStore ..|> DeliveryStore
  InMemoryDeliveryStore ..|> DeliveryStore
  DestinationPublisher ..|> Publisher
  DestinationPublisher --> SocialPostPublisher : social
  DestinationPublisher --> ArticlePublisher : article
  SocialPostPublisher ..|> Publisher
  ArticlePublisher ..|> Publisher
  SimulatedPublisher ..|> Publisher
  SocialPostPublisher --> ChannelTransport
  ArticlePublisher --> ChannelTransport
  ChannelHttpClient ..|> ChannelTransport
```

The **composition root** constructs the dependencies. **Constructor injection** keeps configuration and secrets
out of the services. **Strategy** selects a publisher from the immutable send attempt. **Adapters** translate
external protocols. The database adapter owns conditional writes and lease fencing. The service owns eligibility
and state transitions. The presentation has no access to provider clients.

```ts
// application/publishing/ports.ts
interface Publisher {
  send(attempt: SendAttempt): Promise<ProviderResult>
}

// adapters/publishing/destination-publisher.ts
class DestinationPublisher implements Publisher {
  constructor(private readonly byKind: Record<SendAttempt["kind"], Publisher>) {}

  send(attempt: SendAttempt) {
    return this.byKind[attempt.kind].send(attempt)
  }
}

// bootstrap/delivery.ts
function buildDeliveryConsumer(bindings: RuntimeBindings) {
  const store = new LeasedDeliveryStore(bindings.database)
  const transport = new ChannelHttpClient(bindings.channelCredentials)
  const publisher = new DestinationPublisher({
    social: new SocialPostPublisher(transport),
    article: new ArticlePublisher(transport)
  })

  return new DeliveryConsumer(new DispatchDelivery(store, publisher))
}
```

The attempt kind comes from the stored, approved destination version. A job cannot pick its own provider.
A test wires `new DispatchDelivery(new InMemoryDeliveryStore(), new SimulatedPublisher())`. Use that fake
for orchestration tests and the actual database adapter for races and rollback checks.

## Deployment mapping

| Runtime responsibility | Proposed implementation and initial binding | What changes on replacement |
| --- | --- | --- |
| Atomic state changes | LeasedDeliveryStore, AtomicDecisionWriter and OutboxPublicationWriter over Cloudflare D1 | Replace the persistence implementation and bootstrap binding. Map durable data and prove isolation, conditional updates, unique constraints and atomic outbox writes. |
| Social and article transport | SocialPostPublisher, ArticlePublisher and RemoteAccountConnector through Zernio | Replace request encoders, account binding, capability discovery, callback verifier and result decoders. A protocol change may require new adapters, beyond a new base URL. |
| Work dispatch | DurableJobQueue through Cloudflare Queues | Replace enqueue, acknowledgement and retry translation. Preserve the delivery identity and lease rules. |
| Identity | SessionIdentityReader through Better Auth | Replace session verification and account mapping. The access policy still uses internal actor and workspace IDs. |
| Email | TransactionalMailer through Resend, MessageTemplates through React Email | Replace sender or renderer independently. Retain consent checks, delivery keys and receipt handling. |
| Assets and PDF | ObjectBlobStore through R2, PdfReportRenderer through React PDF | Copy and verify bytes when storage changes. Keep immutable asset and snapshot IDs stable. |
| Website import | WebsiteExtractor through Firecrawl | Replace extraction and normalization. The user still reviews a brand suggestion. |
| Billing | ProviderPriceMap and BillingWebhookController through Stripe | Change external price and event mapping. Plan capacity remains a product decision. |

## A provider swap in flight

Keep internal `DestinationId`, `DeliveryId` and `AssetId` stable. A private binding maps a destination to a
provider connection, remote profile, account and optional site. A delivery attempt records the binding under
which it was sent. A public resource never uses a remote account ID as its primary key.

1. Provision the replacement connection. Reauthorize where needed. Verify the capabilities that each pending
   version requires. Hold unsupported targets for review.
2. Pause new dispatch for affected destinations. Reconcile pending or uncertain sends with their original
   provider. Do not resubmit an uncertain send through a replacement provider.
3. Update bindings for eligible unsent work. Keep confirmed receipts intact. Accept verified late events for
   known attempts, and retire the prior transport after the outstanding work has been resolved.
4. Run the same publisher contract against each implementation. Cover text without media, an article with no
   cover, a missing capability, a remote rejection, an ambiguous timeout and a duplicate callback. Prove a
   database swap with two concurrent claims, stale lease completion and rollback of a rejected decision.

Use a stable callback shape such as `/callbacks/delivery/{endpointId}`. Resolve the configured verifier from a
server-owned endpoint binding. Validate the callback before mapping it to a stored attempt. An endpoint ID alone
grants no authority. Keep raw provider payloads, credentials and transient errors inside the integration boundary.
