# Desktop checks

## GitHub checks

The Outstand workflow runs on pull requests and pushes to main. Each Windows runner installs the pinned
packages and Chromium, generates the UI components, checks types and builds the Worker and web app.
It creates a temporary authentication secret and runs `node tests/checkDesktop.mjs` from this directory.
The runner starts its own local Worker, verifies the sandbox, runs the application and lifecycle tests,
then checks the desktop screenshots. A visual failure uploads the image differences for seven days.
No provider credentials are needed.

To run that command locally, stop your Outstand server on port 4137 first. To run individual tests
against an existing server, use the instructions below.

## Local setup

Follow the [local setup](implementation.md#open-a-workspace) to create a development secret. Start the sandbox with
`pnpm exec vp dev` from the Outstand app directory. Run the checks below in a second terminal
in the same directory. They require Chromium for the installed Playwright version. Set `OUTSTAND_BROWSER` to use
a specific Chromium executable. The browser checks require the local simulator on 127.0.0.1 at port 4137.

## Check motion

Run `node --test tests/motion.test.mjs` against the local sandbox. The tests observe browser animation and transition events with motion enabled, then check keyboard focus and dismissal with reduced motion. Screenshot tests disable animations so they compare the final layout.

Open **Suggest drafts** from Today and close it with Escape. The sheet should travel from the edge and return there. Check **Edit targets** for a shorter centered transition. Open **Filters** in Planner and check that the content below moves with the expanding controls. In the composer, open **Insert link**, press Escape and reopen it with **Add link**. Focus should return to the button used each time.

## Check keyboard access and scale

The visual suite also checks the computed accessibility tree for unnamed controls and dialogs, checks for horizontal overflow and presses Tab in the active surface. A completed connection with no controls should focus its confirmation heading. Use a screen reader to check the announced name, role and state when opening and closing dialogs, changing filters and recovering from an invalid entry.

Run `node --test tests/agencyDemo.test.mjs tests/agencyScale.test.mjs` for the [persistent sample](agency-demo.md) and scale checks. The persistence test exercises local D1. The scale test uses a generated document to exercise four years of analytics and 24,480 post edits. Browser tests page and search 5,000 media records and 3,000 conversations. The timings describe a local run and exclude live provider latency.

## Exercise the workflows

Use `node --test tests/scale.test.mjs tests/partialDelivery.test.mjs` for the large workspace and retry checks. Search runs against 5,000 posts across 50 workspaces in memory. A signed-in browser checks paging and keyboard selection against 55 drafts in D1. The delivery test schedules two local accounts, rejects one destination and retries it twice concurrently. It checks the receipts, inbox and report and verifies that a second organization cannot use those records.

Run `node --test tests/*.test.mjs` for the application and browser tests. They exercise the running Worker, local D1
and the simulated provider and mailbox. The browser tests cover registration, setup, review, scheduling, cancellations,
client links, messages and reports. A separate test checks the column positions in the inbox at four desktop widths.

If a workspace cannot load, **Try again** reopens the same page. Setup appears only after a successful load.
In the planner, press **M** on a movable post or drag it to another day. Check the time before saving. **Escape**
leaves the original schedule intact. **C** opens the format picker and **/** opens search outside text fields.
**Ctrl+K** or **Command+K** opens search. A modal keeps keyboard input inside its own controls.

## Compare the desktop screens

Run `pnpm exec playwright test --config tests/visual.config.mjs`. Each view in the app catalogue has its own
viewport and screenshot. Ten account connection screens also run at the original Pencil size of 1440 by 900.
The suite fixes the clock, waits for fonts and media, and uses reduced motion.
The reference images in `tests/visual` represent the application. Playwright writes comparison artifacts under
`tests/results/visual`. A missing reference fails the check.

The visual suite replays one anonymous sample read from the sandbox database. The invitation preview opens a fresh
local sample because its email renderer needs the matching workspace and session cookie. To check current D1 data
across all views, run `node tests/capture.mjs`. Set `OUTSTAND_CAPTURE` for the output directory. Pass a view
pattern to capture a subset, for example `node tests/capture.mjs "^08[.]"`.

Compare changed screens with their Pencil frames before updating a reference. Pay particular attention to clipped
controls, column alignment, focus and the position of actions. Some states, including a temporary network failure,
have no separate Pencil frame. Set `OUTSTAND_STATES` when running the browser tests to save those interaction states.

After reviewing a deliberate change, refresh just the affected images with a command such as
`pnpm exec playwright test --config tests/visual.config.mjs --grep "08[.]01 " --update-snapshots`.
Rerun without the update flag. To replace the entire dated sample, run `node tests/recordVisualSample.mjs`
and review the resulting screenshots together. The capture contains sample records only. It excludes cookies
and credentials.
