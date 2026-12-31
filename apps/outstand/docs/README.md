# Outstand documentation

## Architecture proposals

- [Target architecture](architecture.md) maps business responsibilities, patterns and dependency direction.
- [Class diagrams](class-diagrams.md) trace services, domain classes, dependency injection and individual adapters.
- [Adapter wiring](adapter-wiring.md) shows how to change a database or provider without renaming services.
- [Application API](application-api.md) defines commands, read models and conflict handling.
- [OpenAPI contract](openapi.yaml) specifies the local organization resources, schemas and HTTP responses.
- [Boosts](boosts.md) explains local ad accounts, approvals, spending limits and paid results.
- [Publishing and recovery](delivery.md) traces one send across multiple destinations and failures.

## Implementation

- [Draft recovery and record links](drafts.md) explains how posts sync and how to recover edits.
- [Planner and workspace refresh](workspace-refresh.md) covers large lists, conditional requests and save behavior.
- [Inbox replies](inbox.md) explains reply suggestions, rules and review.
- [Media uploads](media-uploads.md) covers image optimization, upload progress and reuse.
- [Lifecycle checks](lifecycle.md) follow an empty organization through a simulated delivery and report.
- [Local simulation](simulation.md) covers isolated accounts, the mailbox, billing events and background jobs.
- [Articles and channel edits](composer.md) covers blog metadata, location tags and video export.
- [Provider requests](provider-requests.md) explains publishing, delivery recovery and sandbox inbox imports.

- [API and database tools](inspection.md) includes links to Swagger UI, the private route inventory and the Drizzle Lab diagram.
- [API and database review](api-database-review.md) prioritizes the next non-production workflows and checks.
- [Runtime architecture](runtime.md) maps the running services, ports, adapters and dependency checks.
- [Local organization API](local-api.md) lists working resource paths, write conditions and session scope.
- [Desktop app](implementation.md) covers the local workspace, storage, provider setup and current limits.
- [Agency demo](agency-demo.md) explains how to reopen six months of local client activity.
- [Sample settings](settings.md) covers profiles, notifications, feedback and billing previews.
- [Desktop checks](desktop-checks.md) covers motion, error recovery, keyboard interactions and the visual regression suite.
- [Desktop functionality](functionality.md) lists what works, what remains and how to test the first live client workflow.
- [Client review](review-workflow.md) covers channel decisions, guest links, revisions and local scheduling.
- [Analytics](analytics.md) covers historical measurements, hourly updates and posting suggestions.
- [Report sharing](report-sharing.md) covers client links, PDF export and recurring drafts in local development.
- [Organization access and account connections](organization-access.md) covers member permissions, account linking and local verification.

## Product spec

- [Product overview](product-overview.md): customers, core workflow, principles, and release scope.
- [Plans and access](plans-and-access.md): pricing, AI usage, roles, the Reviewer view, and invites.
- [Feature spec](feature-spec.md): every feature the release design must cover.
- [Integrations](integrations.md): what each vendor provides and what Outstand builds.

## Competitor research

- [Planable feature analysis](planable-feature-analysis.md): feature inventory, short explanations of how each
  capability works, and implications for Outstand.
- [Planable coverage and plans](planable-coverage-and-plans.md): platform coverage, commercial packaging, evidence
  limits, and conflicting source claims.
- The reference board in `Outstand.pen` on the Desktop uses these [24 screenshots](../prior-art/planable/) from the evaluation workspace.

Research snapshot: September 22, 2026, Pacific time. Product availability and pricing can change.
