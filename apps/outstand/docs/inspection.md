# Inspect the API and database locally

Run `pnpm exec vp dev` in `apps/outstand`. The development server serves three views. They only read source definitions. No provider credentials or database records are loaded by the viewers.

| View | What to look for |
| --- | --- |
| [API reference](http://localhost:4137/dev/api) | Filter by tag or path. Expand a method to inspect parameters, responses and errors. Swagger UI loads the [OpenAPI document](openapi.yaml) locally. Request submission and remote validation are disabled. |
| [App routes](http://localhost:4137/dev/routes) | Check the private desktop, guest and local handlers alongside the organization contract. This is a [maintained inventory](../tools/routes.ts). Better Auth handles the `/api/auth/*` subtree. |
| [Database](http://localhost:4137/dev/erd) | Choose an area or a table. A table shows direct neighbors, including incoming references. Open **Inspect** to read the foreign keys, indexes and checks. Copy the URL to share that focus. [Show all](http://localhost:4137/dev/erd?table=) includes the view and technical tables. |

The diagram reads the [Drizzle schema](../src/db/schema.ts). It draws one line for each column pair in a foreign key. Two lines may describe a single composite key. A reference stored inside JSON has no line. Area views omit tables outside the selected area.

## Organizations, workspaces and accounts

An **organization** is the agency. It owns billing, team membership and the workspaces it manages.
A **workspace** is one client’s working area. Posts, conversations, media, approvals and reports belong there.
Each workspace can have several **connected accounts**. For example, an agency could manage Instagram and Google Business in its Fencing Club workspace and manage a different client in another workspace.

| Concept | Where it appears |
| --- | --- |
| Organization | `organizations.id` is the stable key in `/api/organizations/{organizationId}`. Transferring ownership keeps that ID. |
| Workspace | `workspaces` identifies a client by `organization_id` and `id`. Requests use `workspaceId`. The **All workspaces** view combines only the workspaces the current member can access. |
| Connected accounts | `channel_links` belongs to one workspace. The pair of IDs scopes `provider_accounts` and `provider_jobs`. The `account` table stores sign-in identities. |
| Membership | `organization_members` links a user to the agency. Owners and admins have organization-wide access. Member grants assign roles by workspace ID. |
| Active selection | `organization_sessions` saves the chosen organization and workspace scope. The [directory](../src/adapters/server/directory.server.ts) checks current membership and grants for every request. |

Posts, conversations, media, reports, sample accounts, metrics and alerts expose a generated `workspace_id` from the document’s `workspaceId`. A composite foreign key requires a workspace in the same organization. SQLite regenerates the key on every update.

## Keeping the schema in sync

Change [schema.ts](../src/db/schema.ts) and run `node tools/schema.mjs` to refresh the [worker bootstrap](../src/adapters/server/schema.sql). The generator runs Drizzle Kit offline. It preserves the existing inline unique constraints and renders expression indexes from Drizzle metadata. The bootstrap creates missing objects. It does not alter existing tables or migrate stored data.

The server adapters use the Drizzle D1 driver. Complex SQL expressions handle conditional inserts, JSON queries, lease checks and SQLite's `changes()`. The [batch adapter](../src/adapters/server/prepared.server.ts) binds Drizzle output for atomic statements that must run in order.

With the local server running, run `node --test tests/inspection.test.mjs`. This checks the generated bootstrap, creates an in-memory database, compares objects and foreign keys with Drizzle Lab, and exercises the viewers with application and external requests blocked. See the [design review](api-database-review.md) for the gaps these tools exposed.
