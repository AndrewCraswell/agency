# Provider requests in the sandbox

The local Worker gives the [publishing adapter](../src/adapters/server/zernioPublishing.server.ts) a simulated HTTP transport.
The adapter uses the same [v2 contracts](https://zernio.com/openapi-v2.json) for local HTTP responses and for its automated
contract tests. The worker never supplies real API credentials. Media references use `simulation.invalid`. Public hosting,
signed media URLs, provider credentials and live callbacks remain deployment work.

## Check a delivery

Use [the local controls](simulation.md) to inspect the post after processing. Each destination has its own delivery and
attempt. `request.body` contains the approved channel text, media and platform options. Confirmed deliveries have a
provider ID, a platform ID when available and a URL. A first comment is part of the post request. An Instagram Story
omits it. The simulator lists one journal per blog account. Each journal has its own ID, even when the titles
match. An article goes to the selected blog after checking that the account owns it. A different account’s
journal ID fails without creating a publication receipt. A successful delivery saves the returned article URL.

The [platform checks](lifecycle.md#platform-checks) cover publishing with a photo, text posts, blog articles
without covers and a rejected destination that succeeds on retry.

An accepted post can still be processing. Outstand checks the provider record and verifies the attempt, platform and
account. After a lost response it searches by the original attempt ID. Missing or contradictory evidence sends the
delivery to review. It never automatically resends an uncertain article. A confirmed rate limit can be retried.
The organization owner receives a test inbox notice for a failed destination when publishing emails are enabled.

## Import comments and messages

Use a signed-in test organization with a connected test account. Send a JSON page to `POST /api/local/inbox` using the
local headers in [the simulation guide](simulation.md). Use the actual `workspaceId` and `accountId` in both cases.

- For comments, include the local `post` ID and a `comments` array. Each item has a provider comment ID, `platform`,
  `message`, `createdTime` and `from.name`. A comment ID joins the account ID, platform post ID and comment ID with
  colons. Use the platform ID from the delivery receipt.
- For direct messages, include a `conversations` array. Each thread has `id`, `accountId`, `platform`, `participantName`
  and `messages`. Each message has `id`, `conversationId`, `accountId`, `platform`, `direction`, `message` and `createdAt`.
  Use UTC timestamps and the direction `incoming`. Deleted and outgoing messages are skipped.

The worker processes queued messages on its next pass. Open **Inbox**, select the conversation and send a test reply.
The worker checks current access and account health before using the stored thread identity. Read `GET /api/local/replies`
to check the receipt. The sandbox only imports supplied response pages. It does not monitor live conversations.
