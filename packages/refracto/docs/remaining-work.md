# What is left to build

The review app shows every screen of the design. Some of it has nothing behind it yet. This list says what is missing, what
the app shows until then, and what to build.

Nothing here is hidden or made up in the app. An action that isn't built says so in a message, and data that Refracto
doesn't have is left out or shown as an empty state. The demo project (`pnpm --filter @repo/refracto dev`) has all of it
filled in, so each screen can be seen as designed.

In the code, `src/review/notImplemented.ts` lists the actions. `src/review/local/createLocalSource.ts` calls
`notImplemented()` for each one. To build a feature, replace that call, then remove its name from the list and from this
page.

## First: small differences that nobody made

Capturing the same build again should give the same pictures. With 108 stories of the review app, 1 story came back as
changed in each of three runs, by 2 or 3 pixels out of about a million. In one run on a busy computer, 2 stories did, one
of them by 285 pixels. In all of them, the difference was in thumbnails that the browser had made smaller.

| To build | Notes |
|---|---|
| Ignore changes smaller than a chosen share | The setting is designed and has no effect yet. The [design](design.md#repeatable-rendering) argues against a tolerance, and this finding is a reason to look at that choice again |
| Find the cause in the capture | Look at how Chromium scales pictures before hiding the result |

## Sign in, comments, and approvals

Use [Better Auth](https://better-auth.com) for sign-in and the Better Apps modules for the features on top of it. They need a
server and a database, so they arrive with the hosted record store.

| Feature | In the app until then | To build |
|---|---|---|
| Sign in with Microsoft or GitHub, and sign out | The buttons say that it isn't available. The reviewer's name comes from Git | Better Auth with both providers. It connects to Better Apps through `@better-apps/identity-better-auth`, which isn't on npm yet |
| Team page: people, what they look after, review times | An empty state | A list of members, and times measured from saved reviews |
| Component owners | "No owner" everywhere | Read them from `CODEOWNERS`, or let the team choose |

### Comments

Every screen is built: comments on a part, an area, or a whole run, replies, reactions, mentions, resolving, and blocking
an approval. On this computer, the only comment on a run is the note with its review, and sending another says that it
isn't available.

| Feature | In the app until then | To build |
|---|---|---|
| Saving conversations | "Not sent", and the words stay in the box | `@better-apps/comments` for the threads and `@better-apps/reactions` for the emoji |
| Which part of a picture a comment is about | Someone can choose a spot or an area. Parts light up only in the demo | Record the name, role, and box of each element during capture |
| Following a part to the next run, and saying when it is gone | Only in the demo | An anchor kind for parts of a picture, made with `defineAnchor` from `@better-apps/anchors`. It has to keep the old picture |
| Placing a comment without a mouse | Pressing Enter comments on the middle of the picture | Arrow keys that go from part to part |
| Pictures in a comment | Only in the demo | Upload them to where the screenshots are kept |
| Seeing new comments without loading the page again | Not at all | Send changes to the pages that are open |

### Mentions, reviewers, and approvals

| Feature | In the app until then | To build |
|---|---|---|
| Finding people and groups | "People didn't load" | A list of members, and the company's directory for everyone else. `@better-apps/mentions` records who was mentioned where |
| Inviting someone who can't open the project | Not reachable, because nobody can be found | Better Auth's organization features |
| Required and optional reviewers | A run has one reviewer. Choosing another says that it isn't available. Anyone with the files can approve | Better Apps has no approvals module, so write one with `defineFeature`: who has to approve, who did, and when an approval expires |
| Rules for who has to review what | The Settings page says that they aren't available. The demo saves them, and only the number of approvals has an effect there | Work out who is asked from the rules and what changed, when a run arrives |
| Changing a review after it was submitted | A message says that it isn't available | Keep the baselines from before the review, so that they can come back |
| Reminding a reviewer | Not reachable, because there is nobody to remind | The same email as below |

### Inbox and email

| Feature | In the app until then | To build |
|---|---|---|
| The inbox | It says that it isn't available | One message for each mention, reply, resolved comment, and review that someone asked for |
| Emails about them | Nothing is sent | The Settings page shows how each of them looks. Send them with the hosted record store |
| Choosing which emails to get | The Settings page says that they aren't available, and the inbox's button for it is left out | Save each person's choice, then send right away, once an hour, or once a day |

## Runs and pull requests

| Feature | In the app until then | To build |
|---|---|---|
| Starting a run, and running again | A message says that it isn't available | Start the engine from the server, on this computer or through CI |
| Progress while a run captures | A run appears once it has finished | Save progress as stories finish, and send it to the app |
| Runs that couldn't finish, and their full log | They aren't listed. The terminal shows the error | Save the run with its error and log |
| Pull request number and link | Left out | The GitHub Actions adapter |
| Blocking a merge, and sending the review to the pull request | The exit code of `refracto run` is the only gate | A required check on GitHub first, then Azure DevOps |
| Publishing the Storybook | The link opens a copy on this computer, and only for the last run that built one | The publisher in the [design](design.md#publishing-the-storybook) |
| Hosted browsers and shared pictures | Everything is on one computer | The Playwright Workspaces and Cloudflare R2 adapters |

## Reviewing a change

| Feature | In the app until then | To build |
|---|---|---|
| Which styles changed, such as "Corner radius 2px to 4px" | "Refracto can't say which styles changed yet" | Record computed styles during capture, and compare them |
| "Same change elsewhere", and approving those together | Left out | Match the recorded style changes between stories |
| Large runs grouped by what changed | Every story is listed on its own | The same matching, for the whole run |
| Marking a story as flaky | A message says that it isn't available. Such stories aren't set aside | Save the mark with the baselines |
| Finding flaky stories, and the setting for how many runs it takes | "Never" is the only real value | Count how often a story changes and changes back |
| Ignoring an area of a picture | A message says that it isn't available | Save the area with the baseline, and leave it out of the comparison |
| Recording what already fails on main | Such stories are listed apart, but recording them takes `refracto accept --failures` in the terminal | A button on runs from the main branch |
| Each step of an interaction test, with its time | Only whether the whole test passed | Read the steps from Storybook during capture |
| A different set of modes for each story | Every story uses every mode | Read the modes from the story's parameters |

## Accessibility

| Feature | In the app until then | To build |
|---|---|---|
| The fix as a code change, and "Copy fix" | "Refracto can't suggest one yet". "Copy issue" copies what axe-core found | Suggest an edit for the common rules, starting with names and colors |
| The "Fixed" picture beside "Now" | Only "Now" | Apply the edit in the page and capture it again |
| One edit that fixes many stories | Each story is listed on its own | Find stories that share a color token or a component |
| What a screen reader says, and playing it | Left out | Read the name and role from the browser's accessibility tree |
| Fluent UI's own hidden focus helpers | Reported as "Focus stops on something hidden" in about half of the review app's own stories | Decide whether to leave out elements that Tabster marks as its own. They do no harm to people |

## Settings and the app itself

| Feature | In the app until then | To build |
|---|---|---|
| Changing the project's settings | The page shows the values that apply, and saving says that it isn't available | Write to `refracto.config.ts`, or keep them in the hosted store |
| VS Code for the web | A message says that it isn't available. VS Code on this computer works | Open the story's file at the run's commit |
| A smaller first download | One script of 1.6 MB (463 KB compressed), which is fine on one computer | Load each page's code when it opens, before hosting the app |
