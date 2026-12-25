# Local API and database review

Use [Swagger UI](http://localhost:4137/dev/api), the [desktop routes](http://localhost:4137/dev/routes) and [Drizzle Lab](http://localhost:4137/dev/erd?table=) to inspect the running application.

| Area | What to inspect |
| --- | --- |
| Access | Follow workspace and invitation grants to the membership and workspace. Session selection references the current membership. |
| Connections | A connection request and its private portal share one ID. Mail acceptance and account state belong to the same workspace. |
| Approval | Review decisions retain their revision, actor, result and individual targets independently of request replay. |
| Publishing | A publication owns destination deliveries and attempts. A reservation batch owns slots with workspace, post, account, time zone and resolved instant. |
| Processing | The outbox contains due times, attempts, leases and acknowledgments. Open the [simulation guide](simulation.md) to exercise events and recovery. |
| Reads | Workspace queries use scoped indexes. Post lists apply date ranges before projecting results. List cursors depend on ordered IDs and filters. |

See the [local contract](local-api.md) and [remaining feature work](functionality.md).
