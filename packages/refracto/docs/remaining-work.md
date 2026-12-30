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
| Draw a small picture the same in every first capture | `pages-run--only-new-issues` and `pages-run--new-accessibility-issues` show one file in two sizes. In about 1 of 50 first captures, Chromium draws the sizes in another order, and up to 83 pixels of the small one differ. The second capture is always right, so the check passes, but the story takes twice as long. Hiding the whole page for a moment before the picture fixes it, but also changes two approved pictures, so it needs a yes |
| See the Storybook open early on GitHub | `refracto ci follow` has run against copies of real runs. GitHub only starts it from the main branch, so the first pull request after the merge is the real test |
| Publish the Cloudflare package | The [workflow for a dashboard](../action/README.md#a-dashboard-for-your-team) works in any repository, but the only ready-made store is in `@repo/refracto-cloudflare`, which isn't on npm |
| Leave out unaffected stories after a new Tailwind class | Tailwind CSS writes one style sheet for all stories, so a class that nobody used before changes it for all of them, and Refracto captures every story. To do better, it would have to compare the style sheet rule by rule, and find the stories with that class. The order of rules, `@property`, and variables affect other elements too, so this needs a proof of its own |
| Leave out unaffected stories in Angular projects with Compodoc | The preview loads a description of every component, and most edits change it. The [README](../README.md#capture-only-what-can-have-changed) has a way out. Refracto can't ignore the file by itself, because Storybook fills in some inputs from it. It could compare only the part about each story's component, but Storybook looks that up by name while the story runs |
| Notice a preview that opens another story through Storybook's internal store | `storyStore.loadStory` can open any story by its ID. When webpack or Rspack puts both stories in one file, no request shows it, so a change to the other story goes unnoticed until the next full run. Every page has this store, so its name alone says nothing. Refracto would have to notice the call while the story runs |
| Ignore the order in lists of props | With `react-docgen-typescript`, Storybook writes the props of a component and their choices into the finished files, in an order that can be different in two builds of the same code. In a project with Next.js and webpack, 103 of 392 stories then look changed, and in one with Rsbuild all 380. The [README](../README.md#capture-only-what-can-have-changed) has a way out: with `react-docgen`, none of them do. Refracto could ignore the order for the first project, but not for the second, where the minifier also gives other short names to variables |
| Link to the dashboard from `refracto status --json` on your own computer | `review` only has an address in the workflow that saves runs for the dashboard, because nothing else knows the address. It could be a setting of the project, for runs that the dashboard has |
| Compare a pull request with its own last push, too | It only compares with the main branch. A second push captures everything again that the first one changed |
| Say what a story was captured for | The log only has a reason when every story was captured. For one story, it could name the changed file and the way from the story to it |
| Turn on the Storybooks of forks | The code is there, and off. It needs a domain and a few settings, which the [README](../../refracto-cloudflare/README.md#storybooks-of-forks) lists with their cost |
| Publish the packages and the workflow | [Everything is ready](design.md#the-check-in-other-repositories), and a project outside this repository has used it from the packed files. The names are decided: `@better-apps/refracto`, `@better-apps/refracto-container`, and `betterapps-hq/refracto-action`. It waits for an npm token and the public repository. Set the variable `REFRACTO_ACTION_REPOSITORY` and the secret `REFRACTO_ACTION_TOKEN`, which may change files and workflows there. Before the first release, also set the secret `RELEASE_TOKEN` to a token of an administrator of this repository that may write its contents. [`release.yml`](../../../.github/workflows/release.yml) publishes to npm first, and then pushes the new versions to `main`. A rule only lets commits into `main` that passed "Required verification", unless an administrator pushes them. GitHub's own token isn't one. Without the secret, the packages would be on npm, but the push should fail, and the next release would start from the old versions |
| Turn on the farm for this repository | [Capturing on a farm](design.md#capturing-on-a-farm) works and has been timed, but no pull request uses it yet. The check on GitHub still captures on GitHub's machines |
| Notice when a cloud's machines slow each other down | They share processors. On Cloudflare, 100 machines that all started a very large Storybook at once needed 32 seconds for it instead of 18. The farm sees slower stories and then asks for more machines. The limit in `farm/machinePlan.ts` keeps that from growing, but after a first run with 200 machines it takes about 5 runs until it asks for as few as it needs |
| Finish every small run on the farm within 30 seconds | In one large project with webpack, runs of 5% of the stories took 25 to 36 seconds, and 3 of 7 needed more than 30. A few of its stories take up to 29 seconds on a page that has just started. Among the first on a machine, they need 10.7 seconds (median), and 4.4 after more than five others. More machines don't help, because each of them starts with such pages |
| Draw with a project's own fonts | The container only has free fonts. An app that relies on one that comes with the system, such as Segoe UI, is drawn with Liberation Sans. Refracto still notices its changes, but the pictures don't look like the real app |
| Capture without loading the Storybook again | Every screenshot loads the whole Storybook, which takes most of its processor time. Switching to the next story in the same page took 216 ms of it instead of 620, and 58 of 60 pictures were the same. The others would need a fresh page. Something left over from the story before could hide a change, so it needs a yes |
| Farms on Azure and AWS | Each needs a way to start containers, a home for the coordinator, and an object store. The rest is shared |
| Show the browser's small copy of a picture the same way each time | Chromium sometimes draws a thumbnail from another size of the same picture that it has in memory. In about 1 of 2,000 screenshots of the review app, 83 pixels then differ |
| Use it on Azure Pipelines | On hold until GitHub has worked well for some time. A [template](../action/azure/README.md) is there, but it has never run. Its main branch would also have to start with the approved pictures and with `cache/unstable.json`, as on GitHub, or [the project's settings](design.md#what-a-projects-runs-let-pass) don't work there |
| Install with Yarn or Bun on GitHub by itself | The workflow builds with both, but it needs an `install` command to install the packages. It has never run with either of them |
| Build without a script on Windows with the first version of Yarn | `yarn exec` doesn't find any program there. Projects with a `build-storybook` script, which Storybook adds by itself, aren't affected |
| Try the image with Apple's tool | It has only run with Docker and Podman on GitHub, and with WSL on Windows |
| Hold still the videos that Refracto can't reach | Videos in an iframe, in a closed shadow root, or drawn on a canvas still give another picture each time. A live stream, such as a camera, stops at the frame that it happens to show |
| Show the other pages with all of someone's projects | Only the Projects page does. `/runs`, `/library`, and the others without a project in the address show one project from before addresses had one, or nothing |
| Copy today's files before the dashboard is updated | They are in `images/`, `previews/`, and `projects/<name>/`, and have to be copied into `<organization>/<project>/`. Copy them instead of moving them, so that the version before still works |
| Recognize a farm's repositories by their ID | The setting `PROJECTS` only has their names. After a repository gets another name, someone else can take the old one and use the farm for that project. GitHub's proof already carries the ID |
| Keep organizations apart on a farm that they share | The farm's key works for every project on the farm's list. That is right for a farm of your own, where one person has the key | On a farm for many organizations, nobody outside Refracto may get that key. Someone who captures from their own computer needs a key for their project alone |
| Delete a farm's old Storybooks for many projects | They are in `files/` in each project's folder. A bucket rule can only name one folder, and a bucket has up to 1,000 rules. With more projects, a Worker has to delete them on a schedule |
| Save runs with more than about 6,000 results | A story has one result for each mode, so 2,000 stories in four modes are too many. The dashboard refuses results that need more than 11 MB of memory. Runs share equal results in memory, but each one is still read as a whole, so runs with 10,000 results needed more than a Worker's 128 MB in a test with Node. A list could read a summary of each run instead |
| Delete old files from R2, and limit new ones | Nothing limits how many pictures one run can add, and nothing deletes any. A bucket rule could delete Storybooks and runs by age, but images have no date of their last use |

## Projects

A dashboard with one project shows one card. The server of a dashboard for several organizations has all of them, by
team: [`projectLists.ts`](../../refracto-cloudflare/src/projectLists.ts) answers `/api/projects` and
`/api/projects/teams/<id>`.

| Feature | In the app until then | To build |
|---|---|---|
| Waiting for an owner on GitHub | Only in the demo | GitHub has to tell Refracto when an owner still has to agree |
| Connecting Azure DevOps | Its button says that it isn't available | An adapter for `RepositoryList`, and one for its pull requests |
| Deleting a project's last files without a visitor | The server only goes on with it when someone opens a list of projects. Nobody sees these files, but they cost money until then | A schedule for the Worker, in its settings at Cloudflare |
| The workflow that the app writes | The page shows it, but the action doesn't take it yet | `refracto-action` needs the inputs `folder`, `dashboard`, and `capture-on`, and has to do both of its workflows in one |
| `refracto init` with a dashboard | It adds the packages, the settings, and a workflow that keeps the runs on GitHub | Write the lines `dashboard` and `capture-on`, too, as soon as the action takes them |
| Following the first run of a project | The page is there. The server knows when Storybook is built, when the pictures are there, and when a run stopped without any. Before that it says "Waiting for GitHub", and the pictures don't arrive one by one | `refracto ci follow` has to save the pull request, how long the build took, and how many components there are. While the machines work, they have to save how far they are |
| Why a first run doesn't go on | Only "This run didn’t finish". The demo's stories have a screen for each reason: Storybook didn't build, GitHub Actions is off, the folder has no Storybook, there are no stories, the repository is out of reach, a capture service turned the run away, no machine is free, or there is no news | The reasons come from the workflow's log and from GitHub. Reading them needs the permission "Actions: read" for the GitHub App |
| What the last steps say about the pull request | The page names its branch and searches GitHub for it. Once it is merged, the page doesn't say by whom | `refracto ci follow` has to save the number and the title. Asking GitHub who merged it needs the permission "Pull requests: read" for the GitHub App |
| Inviting the team from the last steps | A message says that it isn't available | The same invitations as on the team page |
| Approving the first pictures of a run on main | The review says that it can't commit to that branch | Open a pull request with the approvals, or start the first run from a pull request, as the app's own setup does |
| Changing the folder of a project | The settings show it. Choosing another one says that it isn't available. The name, and who can open the project, can change | A new folder has to exist and be free, and the approved pictures stay in the old one until someone moves them |
| Taking pictures in someone's own Azure or AWS | A message says that it isn't available | See the farms on Azure and AWS above |
| Organizations | The page shows the organizations of someone who has more than one | The sign-in of an organization that has its own |
| Searching in other projects | It finds their names, but only the pull requests, commits, components, and stories of the open one. What someone opened recently is also only from there | An index of every project that someone can open |
| Forgetting the name of someone who left | An admin who removes them from the organization deletes it. Someone who deletes their account at WorkOS keeps it | WorkOS has to tell the server, through a webhook |
| A new run from CI | The Projects page shows it the second time that someone opens it, because the first time only starts the check. With more than 200 projects, it can take more than two | Let the page ask again after a moment, or let CI tell the dashboard that a run is ready |
| A project whose runs can't finish anymore | Its badge stays as it was after the last results | Save such a run with its error |

## Sign in, comments, and approvals

The dashboard that we host uses [WorkOS](https://workos.com) for sign-in. Whoever hosts Refracto themself keeps
today's sign-in with GitHub. The features on top use the Better Apps modules. They need a server and a database, so they
arrive with the hosted record store.

| Feature | In the app until then | To build |
|---|---|---|
| Limit how many organizations someone can set up | Anyone who can sign in can set up as many as they like, and each is also one at WorkOS | A limit for each person, before the dashboard is open to everyone |
| Joining with the organization's email address while sign-ups are closed | WorkOS only makes an account for someone who was invited, so nobody else can join yet | Open the sign-ups in WorkOS, once the limits in this table are there |
| Requiring a team's approval | Only the demo can choose "Must approve". The server says that it isn't available, and shows "Can approve" for every team | A place in the database for each project that needs a team. The statuses of a run have to wait for one of its people, and so do the workflow and the command line. The last one who can approve then has to stay in the team, and removing them from the organization or making them a viewer has to be refused too |
| Guests who already have an account | A message says that inviting them isn't available. This is also so for a guest who was removed, or whose invitation ended after they signed in | WorkOS only sends an invitation for an organization or for a new account. So Refracto has to send that email itself, and needs a service for it |
| Limit who can ask for codes by email | WorkOS allows three codes a minute for each address, but one computer can ask for many addresses | Turn on WorkOS Radar, or limit the requests of each computer in Cloudflare, before the dashboard is open to everyone |
| Someone who was removed from their organization, or is invited as a guest | Nothing yet | The server says why someone can't come in, or who invited them, and the page shows it |
| Suggest people who can approve | The last three who approved something in the newest runs, without people whom their organization removed. A new project has no names | People who can push to the repository but haven't approved anything yet, and leaving out those who lost their access at GitHub. That needs another permission of the GitHub App |
| Sign out only where people sign in | The menu always has it | The server says who is signed in and how |
| Team page: people, what they look after, review times | An empty state | A list of members, and times measured from saved reviews |
| Component owners | "No owner" everywhere | Read them from `CODEOWNERS`, or let the team choose |

### Comments

Every screen is built: comments on a part, an area, or a whole run, replies, reactions, mentions, resolving, and blocking
an approval. The hosted dashboard and `refracto comments` save them. On this computer, the only comment on a run is the
note with its review, and sending another says that it isn't available.

| Feature | In the app until then | To build |
|---|---|---|
| Saving conversations on your own computer | "Not sent", and the words stay in the box | A file next to the runs, if someone needs comments there |
| Which part of a picture a comment is about | Someone can choose a spot or an area. Parts light up only in the demo | Record the name, role, and box of each element during capture |
| Following a part to the next run, and saying when it is gone | A comment follows its story to the next run at the same spot. When the story is gone, the comment shows the old picture | Follow the part itself, once a run records where its parts are |
| Placing a comment without a mouse | Pressing Enter comments on the middle of the picture | Arrow keys that go from part to part |
| Deleting the pictures of deleted comments | They stay with the project's files until someone deletes the project. Only people who can open the project can load them | Look for pictures that no comment has, and delete them |
| Seeing new comments without loading the page again | Not at all | Send changes to the pages that are open |

### Mentions, reviewers, and approvals

| Feature | In the app until then | To build |
|---|---|---|
| Finding people on your own computer | "People didn't load" | Nothing, unless comments get built there |
| What people look after, and their job | The card of a person leaves it out | Component owners, and the organization's directory |
| Inviting someone who can't open the project | Not reachable, because nobody can be found | WorkOS's invitations |
| Several reviewers on your own computer | A run has one reviewer. Choosing another says that it isn't available. Anyone with the files can approve | Nothing, because there is nobody else to ask |
| Asking a whole team to review | Only people can be chosen | Decide whether one of them is enough |
| Asking for more than one approval without naming people | One approval is enough, next to those of the required reviewers | Read the number from the rules below |
| Rules for who has to review what | The Settings page says that they aren't available. The demo saves them, and only the number of approvals has an effect there | Work out who is asked from the rules and what changed, when a run arrives |
| Reminding a reviewer | **Remind** says that it isn't available | The emails below |

### Notifications and email

| Feature | In the app until then | To build |
|---|---|---|
| Notifications on your own computer | The bell is left out | Nothing, unless comments get built there |
| Trying them with the real Novu | The tests use a stand-in for Novu's server | A Novu account, its keys, and the four workflows that `setUpNovu.ts` adds |
| Seeing a new notification right away | The bell asks once a minute | Novu's socket, which needs its browser library |
| Keeping notifications for more than 30 days | Novu's free plan deletes older ones | A paid plan |
| Emails about them | Nothing is sent | The Settings page shows how each of them looks. Send them through Novu, which then also needs people's email addresses |
| Choosing which emails to get | The Settings page says that they aren't available, | Save each person's choice in Novu. Try first whether it can send once an hour to one person and once a day to another |

## Runs and pull requests

| Feature | In the app until then | To build |
|---|---|---|
| Starting a run, and running again, in an app on your own computer | A message says that it isn't available. The hosted dashboard can do both on GitHub | Start the engine from the server |
| The branch that a run was compared with | Left out of the run's details | Save the branch of the baselines with the run |
| Progress while a run captures | "Taking pictures" and a bar without numbers. On your own computer, a run appears once it has finished | Save how many stories are done, and the finished pictures, as `StartedRun`. The machines that capture have no keys, so the results have to reach the dashboard another way, such as one artifact for each group of stories |
| Runs that couldn't finish, and their full log | The dashboard doesn't list them, and their page only says that they didn't finish. The pull request links to the log on GitHub | Save the run with its error and log |
| Pull request number and link | Left out | The GitHub Actions adapter |
| Blocking a merge, and linking to the review from the pull request, on Azure DevOps | GitHub has a check and a comment. Elsewhere, the exit code of `refracto run` is the only gate | An adapter for Azure Pipelines |
| Publishing the Storybook without a dashboard | On your own computer, the link opens a copy, and only for the last run that built one | The publisher in the [design](design.md#publishing-the-storybook) |
| Hosted browsers and shared pictures | Everything is on one computer | The Playwright Workspaces and Cloudflare R2 adapters |

## Reviewing a change

| Feature | In the app until then | To build |
|---|---|---|
| Which styles changed, such as "Corner radius 2px to 4px" | "Refracto can't say which styles changed yet" | Record computed styles during capture, and compare them |
| Large runs grouped by what changed | Every story is listed on its own | Match the recorded style changes between stories. Two that look alike can still have different causes, so the app must not say that they belong together |
| Marking a story as flaky from the library of the hosted dashboard | A message says to do it in a pull request's review, because the library shows the main branch | Open a pull request with the mark |
| Finding flaky stories, and the setting for how many runs it takes | "Never" is the only real value | Count how often a story changes and changes back |
| Ignoring an element that nobody can mark, such as one from a library | Only marked elements are ignored | A setting with selectors. `captureWithoutIgnored` already takes them |
| Recording what already fails on main | Such stories are listed apart, but recording them takes `refracto failures record` in the terminal | A button on runs from the main branch |
| Skipped steps without a name | Only a `step` with a name is listed when an earlier one fails | Describe the other calls from the code of the play function |
| A different set of modes for each story | Every story uses every mode | Read the modes from the story's parameters |

## Accessibility

| Feature | In the app until then | To build |
|---|---|---|
| The fix as a code change, and "Copy fix" | "Refracto can't suggest one yet". "Copy issue" copies what axe-core found | Suggest an edit for the common rules, starting with names and colors |
| The "Fixed" picture beside "Now" | Only "Now" | Apply the edit in the page and capture it again |
| One edit that fixes many stories | Each story is listed on its own | Find stories that share a color token or a component |
| What a screen reader says, and playing it | Left out | Read the name and role from the browser's accessibility tree |
| What turned a story's check off | "Accessibility checks are off". It names the story only when others in the same mode were checked | Record during capture whether it was the project, the mode, or the story |
| Fluent UI's own hidden focus helpers | Reported as "Focus stops on something hidden" in about half of the review app's own stories | Decide whether to leave out elements that Tabster marks as its own. They do no harm to people |

## Settings and the app itself

| Feature | In the app until then | To build |
|---|---|---|
| Changing the project's settings on your own computer | The page shows the values in `.refracto/settings.json`, and saving says that it isn't available. The dashboard opens a pull request | Write the file |
| VS Code for the web | A message says that it isn't available. VS Code on this computer works | Open the story's file at the run's commit |
| A smaller first download | One script of 1.6 MB (463 KB compressed), which is fine on one computer | Load each page's code when it opens, before hosting the app |
