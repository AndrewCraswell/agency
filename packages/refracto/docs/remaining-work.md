# What is left to build

The review app shows every screen of the design. Some of it has nothing behind it yet. This list says what is missing, what
the app shows until then, and what to build.

Nothing here is hidden or made up in the app. An action that isn't built says so in a message, and data that Refracto
doesn't have is left out or shown as an empty state. The demo project (`pnpm --filter @better-apps/refracto dev`) has all of it
filled in, so each screen can be seen as designed.

In the code, `src/review/notImplemented.ts` lists the actions. `src/review/local/createLocalSource.ts` calls
`notImplemented()` for each one. To build a feature, replace that call, then remove its name from the list and from this
page.

## The hosted dashboard and the pull request check

The code is there. These need someone's approval, an account, or another computer.

| To do | Notes |
|---|---|
| Make "Refracto review" a required check | Until then, a failing check doesn't block a merge. This is a setting of the repository. Turn it on once the workflow is on the main branch, because a pull request without the check would wait forever |
| Create the GitHub App and the key for R2 | The bucket and the Worker are there. The [README](../../refracto-cloudflare/README.md) lists the settings. This is also the first test of the sign-in and of saving a run |
| Find out why some stories of the run page draw differently now and then | In each of three runs on GitHub, two or three of the 152 stories needed a second try. The one that was looked at had 3 pixels that were one step of color off. The check passes, but lists these stories as unstable |
| Capture only the stories that a change can affect | Every story is captured in every run. This is the largest step left for speed, because the [benchmark](benchmark.md#the-pull-request-check) shows that the container itself costs little |
| Open a story's published Storybook from the dashboard | The pull request links to it, but "Open in Storybook" in the app says that there is none. The project data holds one Storybook, and the hosted dashboard has one for each run |
| Give each run's Storybook an address of its own | All runs share one, so the Storybook of a pull request from a fork isn't published. Its code could read the others. Cloudflare needs a wildcard address for this, such as `*.storybooks.example.com` |
| Publish the image for screenshots | Each computer builds it now, in about two minutes, and so does every machine of a check in another repository. The workflow "Refracto image" publishes it and prints what to put in `publishedImage.ts`. The download is written and has tests, but no real registry has been tried |
| Publish the packages and the workflow | [Everything is ready](design.md#the-check-in-other-repositories), and a project outside this repository has used it from the packed files. It waits for the names, an npm token, and the public repository. Set the variable `REFRACTO_ACTION_REPOSITORY` and the secret `REFRACTO_ACTION_TOKEN`, which may change files and workflows there |
| Capture on cloud servers | The second option next to the build machine. The [design](design.md#capturing-on-cloud-servers-later) says where it plugs in |
| Use it on Azure Pipelines | On hold until GitHub has worked well for some time. A [template](../action/azure/README.md) is there, but it has never run |
| Build the Storybook with npm, Yarn, or Bun | `refracto run` only knows pnpm. With the others, build it first and use `--build-dir`. The check on GitHub does this by itself |
| Try the image with Podman and Apple's tool | It has only run with Docker on GitHub, and with WSL on Windows |
| Pause videos and go back to their start | A story with a playing video gives another picture each time |
| Show several projects in one dashboard | One Worker shows one project |
| Delete old files from R2, and limit new ones | Nothing limits how many pictures one run can add, and nothing deletes any. A bucket rule could delete Storybooks and runs by age, but images have no date of their last use |

## Sign in, comments, and approvals

Use [Better Auth](https://better-auth.com) for sign-in and the Better Apps modules for the features on top of it. They need a
server and a database, so they arrive with the hosted record store.

| Feature | In the app until then | To build |
|---|---|---|
| Sign in with Microsoft or GitHub, and sign out | The buttons say that it isn't available. The reviewer's name comes from Git | Better Auth with both providers. It connects to Better Apps through `@better-apps/identity-better-auth`, which isn't on npm yet |
| Comments on a point of a picture, and resolving them | The tool opens and says that it isn't available | `@better-apps/comments`, and an anchor kind for a point on a picture, made with `defineAnchor` from `@better-apps/anchors` |
| Placing a comment with the keyboard | Only a mouse or a finger can choose the point | Arrow keys that move the point |
| Reviewers and approvals | A run has one reviewer. Choosing one says that it isn't available. Anyone with the files can approve | Better Apps has no approvals module, so write one with `defineFeature`: who has to approve, who did, and when an approval expires |
| Team page: people, what they look after, review times | An empty state | A list of members, and times measured from saved reviews |
| Invitations | Not reachable, because the team page is empty | Better Auth's organization features |
| Component owners | "No owner" everywhere | Read them from `CODEOWNERS`, or let the team choose |

### Not designed yet

The design stops at a single comment and one reviewer for each run. The app shows nothing for the rest, so each of these
needs a design first.

| To design | What it builds on |
|---|---|
| Replies, so that a comment can become a conversation | `@better-apps/comments` has threads |
| Editing and deleting a comment, and opening a resolved one again | `@better-apps/comments` |
| Mentioning someone, and choosing from a list while typing | `@better-apps/mentions` |
| Comments on a whole run instead of one picture | `@better-apps/comments` |
| Every open comment of a run in one list, with the pictures they are on | `@better-apps/comments` |
| Several reviewers, with who approved, who asked for changes, and who is still missing | Refracto's own approvals feature |
| A comment that has to be resolved before anyone can approve | Both |
| An inbox for mentions, replies, and reviews that wait, with messages in email or Teams | `@better-apps/mentions` records who was mentioned where |

## Runs and pull requests

| Feature | In the app until then | To build |
|---|---|---|
| Starting a run, and running again | A message says that it isn't available | Start the engine from the server, on this computer or through CI |
| Progress while a run captures | A run appears once it has finished | Save progress as stories finish, and send it to the app |
| Runs that couldn't finish, and their full log | They aren't listed. The terminal shows the error | Save the run with its error and log |
| Pull request number and link | Left out | The GitHub Actions adapter |
| Blocking a merge, and linking to the review from the pull request, on Azure DevOps | GitHub has a check and a comment. Elsewhere, the exit code of `refracto run` is the only gate | An adapter for Azure Pipelines |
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
