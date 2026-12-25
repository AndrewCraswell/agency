# Test a new agency from signup to reporting

Start the [local simulator](simulation.md) in `apps/outstand`. From a second terminal in that folder, run
`node --test tests/lifecycle.test.mjs`. The check uses Playwright Chromium. Set `OUTSTAND_BROWSER` to a Chromium
executable if needed. Set `OUTSTAND_STATES` to a directory to save desktop screenshots.

The test checks for the sandbox at `http://127.0.0.1:4137` before creating a unique test login. It leaves the
signed-in organization in the local database. No production credentials, client accounts or email are needed.

## What the check verifies

1. A new agency signs up and creates one empty workspace.
2. The owner creates a single connection link. A client opens it in a separate browser session and connects
   simulated LinkedIn and X accounts. Both connections persist after the owner reloads the app.
3. The owner writes a text post, starts internal review, approves both versions and schedules them in the planner.
   The check waits for the scheduled minute, runs the local worker and verifies both provider receipts.
4. The simulator supplies a comment on the published LinkedIn post. The owner reviews a test reply and marks the
   conversation done. The check verifies a single receipt and the saved conversation.
5. The simulator records reach of 120 on LinkedIn and 30 on X. The owner creates a monthly report. The saved
   snapshot must count one published post, both channels and combined reach of 150.

The [test](../tests/lifecycle.test.mjs) drives the same screens as the owner and client. It uses the application
API to set the test workspace to UTC and check saved records. The browser also uses UTC to avoid ambiguous times
when clocks change. The [sandbox controls](simulation.md#controls) supply provider events and run the worker.
Allow about two minutes for startup and the scheduled minute to pass.

## Platform checks

Run `node --test tests/lifecyclePlatforms.test.mjs` with the same sandbox running. These checks use signed-in
API sessions, the application’s editing and reporting functions and the local delivery worker.

- **Instagram and Google Business** share an uploaded photo. A guest requests a change to the Instagram caption,
  checks the revised post and approves both destinations. The simulator rejects Google Business once. Retrying
  the failed attempt must leave the Instagram receipt unchanged. A comment, reply and report follow the same post.
- **WordPress and Shopify** each receive an article without a cover. Each request carries its own blog and author.
  Trying the other site’s journal must fail without a receipt.
- **Facebook and LinkedIn** serve separate clients in one agency. Each gets a text post and first comment. Reusing
  an upload or attributing results across clients must fail. The check advances the reporting date in memory to
  verify each recurring draft includes only that client’s results and runs once per period.

See [provider requests](provider-requests.md) for the receipt fields and the boundaries of the simulation.
