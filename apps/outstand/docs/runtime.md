# Runtime architecture

The [target architecture](architecture.md) describes the intended product. This page maps the locally runnable code.
The [local API](local-api.md) implements the organization [contract](openapi.yaml) using local storage and simulated delivery.

The [Drizzle schema](../src/db/schema.ts) defines the database for authentication and application adapters.
See [inspection tools](inspection.md) for the local diagram, OpenAPI browser and schema generation command.

## Dependency direction

The [Worker entry point](../src/server.ts) delegates to the [composition root](../src/api.server.ts). It authenticates
the request, resolves the active organization, and wires the concrete adapters. The browser and the Worker can both call
application functions. Domain modules depend on their own types and schema validation. Application modules can also
import domain modules. Neither layer loads a router, a UI library, a provider SDK, or the database.

| Workflow | Application operation | Domain policy | Boundary |
| --- | --- | --- | --- |
| Open and save | [OrganizationService](../src/application/organization.ts) | [Access projection and merge](../src/domain/access.ts) | [OrganizationStore and OrganizationResources](../src/application/ports.ts) |
| Edit a draft | [editDraft](../src/application/editDraft.ts) and [savePost](../src/application/savePost.ts) | [Validation, revision and history](../src/domain/posts.ts) | [Organization resource controller](../src/adapters/server/organizationRoutes.server.ts) |
| Plan a week | [organizationQueries](../src/application/organizationQueries.ts) and [postSelection](../src/application/postSelection.ts) | [Goals](../src/domain/goals.ts) and [scheduling](../src/domain/scheduling.ts) | The desktop and HTTP reads share the same counting and destination rules |
| Approve or request changes | [DecideReview](../src/application/decideReview.ts) | [Per-channel decisions and threshold](../src/domain/approval.ts) | [Review controller](../src/adapters/server/reviewController.server.ts) for members and guests |
| Return held posts to review | [Post transitions](../src/application/postTransitions.ts) | [Destination conflicts](../src/domain/scheduling.ts) and [saved time slots](../src/domain/postingTimes.ts) | Batch actions check the whole selection before modifying a post |
| Onboard a client | [Workspaces](../src/application/workspaces.ts) and [first week](../src/application/firstWeek.ts) | [Workspace and post shapes](../src/domain/model.ts) | The site reader and asset uploader supply validated results |
| Work in the inbox | [Conversation operations](../src/application/conversations.ts) | [Local messages](../src/domain/conversation.ts) | State changes require the expected prior state |
| Edit a report | [Report drafts](../src/application/reportDrafts.ts) | [Layout validation](../src/domain/reportSettings.ts) | A sent snapshot cannot be refreshed, rewritten or rescheduled |
| Record activity | [trackChanges](../src/application/recordActivity.ts) | [Digest and delivery preferences](../src/domain/activity.ts) | An injected [destination map](../src/adapters/activityTargets.ts) keeps screen IDs out of the operation |
| Import metrics | [importMetrics](../src/application/importMetrics.ts) | [Observation validation and merge](../src/domain/measurements.ts) | [Import controller](../src/adapters/server/analytics.server.ts) with local sample or file input |
| Prepare reports | [Recurring drafts](../src/application/reportRecurrence.ts) | [Report snapshot](../src/domain/reportSnapshot.ts) | OrganizationService uses the injected clock and conditional store |
| Connect accounts | [manageAccounts](../src/application/manageAccounts.ts) | [Connection contracts](../src/domain/connections.ts) | [Account store](../src/adapters/server/accountStore.server.ts), [provider gateway](../src/adapters/server/channelProvider.server.ts) and [transport](../src/adapters/server/channelTransport.ts) |

## Changing a boundary

- A replacement view can observe [OrganizationSession](../src/application/organizationSession.ts) or use the local
  resource reads. The [React hook](../src/shell/useOrganizationSession.ts) handles subscription, session opening and redirects.
  The [HTTP transport](../src/adapters/organizationTransport.ts) owns paths, headers and response parsing.
- A replacement [repository](../src/adapters/server/organizationRepository.server.ts) implements the read projection
  and accepts a [resource commit](../src/application/resourceChanges.ts). The [transaction adapter](../src/adapters/server/transactions.server.ts)
  checks versions for the affected keys, including deleted rows. Guest decisions recheck the grant in the same batch.
  The organization revision orders reads and records the last change to each key. Profile values and preferences
  are stored by key. The read projection combines them with the organization's initial settings and recent events. Each insertion writes just the new row.
- The [command controller](../src/adapters/server/commandRoutes.server.ts) stores the immutable response and every
  requested change together. The [dispatch loop](../src/application/dispatch.ts) takes a clock, a delivery store
  and a publisher. [Worker tests](../tests/dispatch.test.mjs) exercise the lease, failure and recovery behavior.
- A replacement social provider implements AccountProvider and AccountGateway. A provider binds its gateway to
  a verified profile. The application checks the selected client, pending disconnects and current connection before
  proceeding. The account store owns the conditional update. The [portal adapter](../src/adapters/server/connectionPortals.server.ts)
  handles request links, expiry and cleanup of incomplete sign-ins. Replacing the portal backing store also requires
  changing this adapter.

The [dependency test](../tests/architecture.test.mjs) loads every domain and application module in plain Node
and checks its runtime imports. [Application tests](../tests/application.test.mjs) replace storage, clocks and providers.
[Operation tests](../tests/operations.test.mjs) check onboarding, atomic transitions, inbox state and report locks.
[Resource tests](../tests/resources.test.mjs) exercise the local Worker through HTTP.

## Local delivery

The [publishing worker](../src/adapters/server/deliveryWorker.server.ts) runs with a local simulator. It has no
provider client or integration keys. Publication polling reports simulated receipts separately from live account
history. See [publishing and recovery](delivery.md) for scheduling, holds and retry rules.
