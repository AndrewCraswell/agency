# Refracto design

Status: the local path, the review app, the shared image for screenshots, and the check for pull requests are built. Storage in
Cloudflare R2, the hosted dashboard, and the published Storybooks are built too. The dashboard is online, but nobody can sign in
yet, so those parts have only run against stand-ins.
[What is left to build](remaining-work.md) lists the rest, and [the plan for the command line](cli.md) says how everything in
the dashboard will work in a terminal. "Refracto" is a working name.

Refracto takes a screenshot of every story in a Storybook, compares each one with an approved baseline, lets a person
approve or reject the differences, and tells CI whether the change can merge. It can also publish the Storybook to a link the
team can open. It runs on the user's own machines or cloud
accounts, so cost follows compute time and not the number of snapshots.

This milestone builds the foundation: a small engine, a few well-shaped contracts, and the smallest useful set of
adapters. A public plugin system comes later.

## One pipeline

1. **Build** the Storybook once, or take a build that already exists.
2. **Plan** the captures: every story in `index.json`, multiplied by the configured modes.
3. **Capture** each story in parallel workers: its screenshot, play-function result, and accessibility violations.
4. **Compare** each result with its baseline. Matching hashes finish here, without decoding or downloading an image.
5. **Report** to the terminal, JSON, and JUnit, and exit with a code that CI can gate on.
6. **Review** the changes in the review app or in the terminal. Accepting a change updates the baseline.

For a pull request, a second workflow also publishes the build as soon as it is there, and links to it.

A mode is a named combination of viewport, color scheme, and Storybook globals, such as `dark-mobile`. The review app
shows that one as "Dark Mobile". A name that has spaces or capitals stays as written.

Each mode inherits the project's browsers or replaces the list. Before capture, Refracto expands the mode into one
entry per browser. Every key ends in `@chrome`, `@firefox`, `@safari`, or `@edge`. The browser
doesn't change the story's globals. The same queue distributes all entries, and each worker reuses pages by browser.
The review app shows the browser alongside the mode name in a mixed run. Baseline files belong to the individual
browser environments, so adding a browser leaves existing comparisons in place.

A story can choose its own screen in Storybook, with `globals: { viewport: { value: "mobile1" } }`. It then gets that one in
every mode, because it looks that way for everyone who opens it, and its test can look for something that a wide screen hides.
Storybook only says so once the story is there, so Refracto opens it a second time on the right screen. The result has the
size, and the review app shows it. The project's own default, in `initialGlobals`, changes nothing: that is what modes are
for.

Local and cloud runs use this same pipeline. They differ only in the adapters named in the config:

```ts
// refracto.config.ts: local
export default defineConfig({
  runner: localRunner(),
  blobs: localFolder()
})

// The same project, captured in the image that the whole team shares, with images and runs in Cloudflare R2
const bucket = r2({ accountId, bucket: "refracto", accessKeyId, secretAccessKey })
const objects = projectObjects(bucket, { organization: "acme", project: "shop" })

export default defineConfig({
  runner: containerRunner(),
  blobs: imagesIn(objects),
  records: { ...localFiles(), ...runsIn(objects) } // baselines stay in git
})
```

## Structure

| Location | Contents | May import |
|---|---|---|
| `contracts/` | Adapter interfaces and the data types they exchange | Nothing else in Refracto |
| `engine/` | Plan, capture, compare, and review logic | `contracts/` |
| `adapters/` | Local runner, local folder, reporters, and a folder for each [git host](#git-hosts) | `contracts/` |
| `review/` | What the review app shows and can do, its web server, and `local/`, which reads saved runs | `contracts/`, and `engine/` for decisions |
| `web/` | The review app, in React and Fluent UI v9 | The types in `review/` |
| `farm/` | What a [farm](#capturing-on-a-farm) needs that is the same in every cloud: the program of its machines, the coordinator, and the connection to them | `contracts/`, `engine/`, `adapters/` |
| `project/` | What a command does in a project: config loading, [building the Storybook](#building-the-storybook), running, joining parts, and default adapters | Everything |
| `@better-apps/refracto-cli` | The commands, and everything they print or ask | Small parts of `@better-apps/refracto`, and `project.ts` of the one in the project |
| `@better-apps/refracto-container` | Runner that captures in one pinned Linux image, on any computer | `@better-apps/refracto/contracts` and `adapters/` |
| `@repo/refracto-cloudflare` | R2 object store, a Worker with the hosted dashboard and the published Storybooks, and a Worker that is a farm | `@better-apps/refracto/contracts`, `adapters/`, `farm/`, and `review/` |

The first seven are folders in `@better-apps/refracto`, and `demo/` holds a made-up project for the review app.
`engine/stabilizers/` holds what makes a picture [repeatable](#stabilizers), and `story.ts` is the one file that a
project's stories may import. Lint rules enforce the import column, so an adapter can't reach into the
engine and the engine can't depend on a particular adapter. Cloud SDKs stay in their own packages. Playwright is a peer
dependency. `@better-apps/refracto`, `@better-apps/refracto-cli`, and `@better-apps/refracto-container` are ready for npm. In the monorepo they run from
their TypeScript source. Node doesn't do that inside `node_modules`, so the published packages hold JavaScript.

## Contracts

An adapter is a plain object returned by a factory function. The engine never looks an adapter up by name.

```ts
/** Decides where browsers run. */
interface CaptureRunner {
  name: string
  defaultWorkers: number
  open(request: { browser: BrowserName; launchArgs: readonly string[] }): Promise<CaptureSession>
}
interface CaptureSession {
  os: "windows" | "linux" | "macos"
  connect(): Promise<Browser> // a Playwright browser for one worker, which other workers may share
  close(): Promise<void>
}

/** Many machines somewhere else that capture a run together. */
interface CaptureFarm {
  name: string
  images: Required<BlobStore> // where its machines find approved pictures, and save new ones
  open(request: {
    project: string
    targetMs: number // from the finished Storybook to the last answer
    machines: number // never more than this
    isPartial: boolean // only what changed
    program: Uint8Array
  }): Promise<FarmSession>
}
interface FarmSession {
  machines: number
  waitForMachine(): Promise<string> // the environment once every browser is ready
  prepare(run: { files: Uint8Array; settings: string }): Promise<void> // before there is work
  share(tasks: readonly { name: string; text: string }[]): AsyncIterable<string> // answers, in any order
  close(): Promise<void>
}

/** Puts a built Storybook online. */
interface SitePublisher {
  name: string
  publish(request: {
    buildDir: string
    project: string
    branch: string
    commit: string
    access: "private" | "public"
  }): Promise<PublishedSite>
}
interface PublishedSite {
  commitUrl: string // always this build
  branchUrl: string // the branch's latest build
  authorize(context: BrowserContext): Promise<void> // lets a capture browser open a private site
}

/** Stores immutable bytes under their SHA-256 hash. */
interface BlobStore {
  name: string
  read(hash: string): Promise<Uint8Array | null>
  write(hash: string, bytes: Uint8Array): Promise<void> // writing the same hash twice is safe
  previews?: Pick<BlobStore, "read" | "write"> // small copies, under the hash of the image they show
}

/** Keeps files under names, such as a bucket does. A cloud provider only needs this one. */
interface ObjectStore {
  name: string
  has(key: string): Promise<boolean>
  read(key: string, length?: number): Promise<{ bytes: Uint8Array; version: string } | null>
  write(key: string, bytes: Uint8Array, options: WriteOptions): Promise<boolean> // false if someone else saved first
  list(prefix: string, limit: number): Promise<readonly { key: string; version: string }[]>
}

/** Keeps run records and approved baselines. Each half can also stand alone, because they often live apart. */
interface RecordStore extends RunStore, BaselineStore {}
interface RunStore {
  name: string
  saveRun(run: RunRecord): Promise<void>
  updateRun(id: string, change: (run: SlicedRun) => Promise<SlicedRun>): Promise<SlicedRun> // starts from the latest save
  openRun(id?: string): Promise<SlicedRun | null> // no ID means the latest run
  openRuns(limit: number, filter?: RunFilter): Promise<readonly SlicedRun[]> // newest first
  loadRun(id?: string): Promise<RunRecord | null> // no ID means the latest run
}
interface BaselineStore {
  loadBaselines(scope: BaselineScope, keys?: readonly string[]): Promise<BaselineManifest | null> // keys: only those are needed
  findPreviousBaselines(scope: BaselineScope, keys?: readonly string[]): Promise<readonly BaselineManifest[]> // same system and browser, other environments, newest first
  updateBaselines(scope: BaselineScope, changes: AsyncIterable<BaselineChange>): Promise<string | null> // the new commit
}
/**
 * A run in slices. Each one is the run with only some of its results, and with only what people decided about those. All
 * results of a story are in the same slice.
 */
interface SlicedRun {
  saved: {
    head: RunRecord // the run without any results
    read(start?: string): AsyncIterable<RunRecord> // everything, or what is in the slices of the keys that start this way
    readChanges(storyIds?: ReadonlySet<string>): AsyncIterable<RunRecord> // only what someone can decide about
    countSettledIssues(): number // the accessibility issues of all settled stories
  }
  change(saved: RunRecord): RunRecord // makes a slice as it will be saved
  storyIds?: ReadonlySet<string> // the stories without a change that the decision is about, such as one to mark as flaky
}
type CaptureEnvironment = { id: string; os: OperatingSystem; browser: BrowserName; browserVersion: string }
type BaselineScope = { project: string; environment: CaptureEnvironment; branch: string; commit: string }
// The image hash, what the story ignores, the failing elements per rule, how the story already fails on main, and
// whether it is flaky
type BaselineEntry = {
  image: string | null
  ignored?: IgnoredElements
  violations: Record<string, number>
  failure?: RecordedFailure
  flaky?: true
}
type IgnoredElements = { areas: Box[]; image: string } // where they are, and the hash of the image without them
type RecordedFailure = { reason: FailureReason; message: string }
type BaselineManifest = { environment: CaptureEnvironment; createdAt: string; entries: Record<string, BaselineEntry> }
type BaselineChange = { key: string; from: BaselineEntry | null; to: BaselineEntry | null } // null means no baseline

/** Knows one CI service. */
interface CiProvider {
  name: string
  detect(env: Env): boolean
  readChange(env: Env): Promise<{ commit: string; branch: string }> // the change that is tested, which git can't tell
  requestProof(audience: string, env: Env): Promise<RunProof> // shows one server which repository the run belongs to
  reporter: Reporter // shows the result on the service's own page
}

/** Writes a finished run in some format. The run comes in slices, because it can have more results than fit into memory. */
interface Reporter {
  name: string
  write(run: SlicedRun, summary: RunSummary, outputDir: string): Promise<string> // returns the file it wrote
}
```

Four boundaries matter most:

- **A runner only supplies browsers.** The engine owns everything that happens on the page, so a story is captured the
  same way everywhere. A runner that can't apply the launch flags still works: its images get their own environment.
- **Where browsers run and where the Storybook is served are separate choices.** The engine has a small web server of its own.
  Capture browsers load the Storybook from that server or from the published address. A runner whose browsers are elsewhere
  must let them reach the engine's local addresses. The container does that with Playwright's `exposeNetwork`. The engine's
  server has the same address in every run, and if another program has its port, such as a second run at the same time, only
  stories that show their address can look different.
- **Approvals are sent as changes, not as a whole file.** Two people approving different stories can't overwrite each
  other. Each change also names the baseline it replaces, so a store can refuse an approval that is out of date.
- **A blob store never decides anything.** The engine checks each hash after reading, so a damaged image fails clearly.
  Every run also writes the images of its unchanged stories, so that a fresh clone gets its approved images back. A store
  should check whether it has an image before it sends the bytes, as the local folder does.

Each contract has a shared Vitest suite that every adapter in this repo must pass.

A contract enters the code when it has two adapters to describe, so `SitePublisher` exists only in this document for now. The
hosted dashboard needs less: `StorybookStore` saves a build under the ID of its run. The contracts for
[git hosts](#git-hosts) are an exception. They have only GitHub so far, but Azure DevOps comes next.

### Git hosts

Everything outside of `adapters/github/` asks a contract and doesn't know which host answers. A lint rule enforces that.

| Contract | Question |
|---|---|
| `CiProvider` | What is tested, and how does the run show which repository it belongs to? |
| `RepositoryHost` | Is that proof real, and what may this person do in the repository? |
| `BranchFiles` | What is on a branch, and how are files committed to it? |
| `PullRequests` | Where do the statuses and the comment go? |
| `RepositoryList` | Which repositories can this person see, and [what is in them](#finding-the-storybooks-in-a-repository)? |

- **What is the same for every host exists once.** `gitBaselines` has the rules for approvals, and starts again when someone
  else committed first. `reviewComment.ts` decides what a comment says. An adapter only reads, writes, and draws.
- **Few places choose a host.** `ciProviders.ts` has the list for build machines. On a server, only `worker.ts` and
  `farmWorker.ts` name one.
- **What only one host can do isn't part of a contract.** Only two commands know GitHub. `refracto ci follow` needs a
  second workflow that GitHub starts [with the code on the main branch](#two-workflows-at-the-same-time), and
  `refracto status --run` reads what the first one saved.
- **A repository has the address of its host, an ID, and a name.** The ID survives a new name. The address is there
  because an organization's own server has IDs of its own.

Another host needs a folder with an adapter for each of these contracts, and the adapters have to pass the shared tests. It
also needs a line in each place that chooses a host, its logo, and a template for its pipelines. If it needs more than that,
the contract is wrong and changes first.

### What changed while building the local path

| Change | Why |
|---|---|
| `RecordStore` gained `findPreviousBaselines`, which returns every other environment's baselines, newest first. `BaselineManifest` stores its environment and when it was created | The review after a browser upgrade needs the earlier baselines, and only the store knows what it holds. It returns all of them because a review can be half finished when the next upgrade arrives |
| `RunStore` finds the newest run of a branch with `openRuns(1, { branch })` | The dashboard only reads the newest 200 runs, and an older one can still be opened from a link. Without this, a replaced run could be approved again once its replacement was that old, too |
| `SlicedRun` gained `readChanges`, and `RunStore` lost the ways to read many whole runs | A decision, a row in a list, and the search for unreliable baselines only need what changed. A run of 200,000 stories in which 40 changed is as fast for them as a small one |
| `RunFilter` gained `after` | "Is there a newer run of this branch?" only has to look at the few that came later |
| `RecordStore` gained `updateRun`, and `updateBaselines` no longer loses anything when two updates overlap | Someone can review in the terminal and in the app at the same time, and each save used to replace the other one |
| `BaselineScope` carries the whole environment, not only its ID | A store has to match the system and browser without taking an ID apart |
| Each result holds the environment it was compared with and the violations accepted before the run, instead of the run holding one previous environment | Stories in the same run can have their newest approved image in different environments |
| `BaselineEntry.image` can be null | Someone can ignore a new story's accessibility issues before they approve its image |
| `BaselineEntry.failure` was added, and only for stories that fail | A failure that is already on main doesn't block other branches, and CI starts from a fresh clone, so it only knows what is committed |
| `BaselineEntry.flaky` was added, and only for stories that someone marked | A flaky story shouldn't block any branch, so the mark has to be committed like an approval |
| `BaselineEntry.ignored` was added, and only for stories that mark an element | The comparison needs the approved image without those elements. A run on main can draw that one again, but not the one with them |
| `BaselineStore` can load the baselines of some keys, and `BranchFiles` commits many files at once | Each component has a file of its own, and an approval should neither read all of them nor make a commit for each |
| A decision gets the run in slices, and its approvals go to GitHub in groups that end up in one commit | A run can have more results than fit into memory. Whether a run is approved only becomes clear after its last result, so a decision reads the slices several times and never keeps them |
| `RunStore` gained `openRun` and `openRuns`, and the server's lists come one by one (`StreamedSource`) | A page about all results of a run would otherwise hold them all. The answer is the same JSON, but it's written while the slices pass by, and a page that needs the best few keeps only those |
| `Reporter.write` also receives the summary | Otherwise each reporter would decide for itself whether a run passed |
| A store that several machines use has `started`, next to its runs | The dashboard shows a run while its pictures are taken. A run without results isn't a `RunRecord`, and keeping it apart means that nothing else has to expect one |
| `connect()` may return a browser that other workers share | Four workers per browser was about as fast as one each, with a quarter of the browsers to start |

### Checks on the foundation

- Adding an adapter to an existing area needs no engine change. The container and R2 were the test. The container needed none.
  R2 split `RecordStore` in two, because runs live in the bucket and baselines in git, and gave `read` an optional length, so
  that the dashboard can learn a picture's size without downloading it.
- Even that took about 7 seconds for the 190 pictures of a run with 93 changed stories. A Worker waits for six files at a time,
  and Cloudflare runs several copies of it, which don't share what they remember. So a run is saved with the sizes of its
  pictures, and with the names of those that are missing. The dashboard then reads two files, however many stories changed. It
  only looks at the pictures of older runs.
- Built-in adapters use only the public contracts, enforced by lint.
- Nothing is built for a hypothetical adapter. Known strains are written down below instead.

The launch flags are the likeliest place for the runner contract to break. Playwright sets them when it starts a browser,
and a hosted browser may already be running. The Microsoft pages checked so far don't say whether Workspaces accepts them.

### Where later adapters would strain a contract

| Later adapter or feature | Strain | Expected answer |
|---|---|---|
| Yarn, npm, Bun, Deno | None for running commands | |
| Azure Blob, S3, MinIO | None known. Each one is another `ObjectStore` | |
| Deleting old images | A blob store can't list or delete | Add optional methods |
| Refracto's own Windows VMs | Streaming every page action to a far-off browser may be slow | Run the whole engine on each VM and split the plan, instead of adding a runner |
| Azure DevOps | None known | |

## The review app

`refracto open` serves the app from this computer. The app only talks to a `ReviewSource`, an interface with one method for
each thing it loads or does. Two sources exist: `createLocalSource` reads the runs that Refracto saved, and
`createDemoSource` holds a made-up project in memory. The hosted dashboard uses the first one too, with other stores.

- **One request handler.** `handleReviewRequest` takes a web-standard `Request` and returns a `Response`. The local server,
  the tests, and Storybook all use it, and it could run on Cloudflare Workers.
- **A run opens at the first screenshot to decide on.** There is no page in between. The list beside the pictures shows
  what is left, and the run's name opens its branch, browser, and other facts.
- **Every screenshot that changed gets a decision of its own.** A story that changed in two modes needs two, because a change
  can be right in one mode and wrong in the other. A mode that looks the same needs none, unless it has a new accessibility
  issue. Then ignoring the last new issue, with a reason, is the decision. Choose Undo to reopen the screenshot
  and leave other decisions in place. A story is done once all its screenshots are, and it
  counts as rejected when one of them is.
- **A review can load in parts.** The server sends the counts of a run, up to 200 lines of its list, what a search finds, or
  a single story. It reads the short lines for that, and the results of only the stories that it shows. A group of the list
  is `attention`, `change`, `flaky`, `known`, or `done`, and `storyGroups.ts` has the rules for them. The list knows nothing
  about comments, so a story that only a comment holds up stays in its group. Short reviews fit on one page. Longer ones
  load one story at a time.
  The list and the drawer of reviewed stories keep a component together for up to 200 stories, including on the last
  page. They fetch nearby pages as you scroll. Use "Find a change" to search every story. The browser’s own search
  only sees the pages on screen and the ones close by. Approved and rejected stories follow the order of the list.
  Library and Accessibility also request pages. Sorting and filtering apply before the server selects a page.
  In a paged Library, screen readers announce the page number with each group so you can tell repeated groups apart.
- **Approving everything covers only what someone could see.** The counts come with a name for that version of the run.
  `readyDecisions.ts` compares the lines of that version with the ones of today, and leaves open what became ready since. It
  stops with a message when a newer run has replaced this one, when someone captured this one again, or when more than
  1,000 stories became ready since. A screenshot whose last issue the same review ignores needs a verdict of its own.
  The approval is a rule with individual exceptions, so it doesn't grow with the run. Before it saves, it looks for the
  approved picture of each change,
  because nobody could compare a change without it. A change whose picture is gone stays open.
- **The app doesn't claim that changes belong together.** Two pictures can change alike for different reasons, and Refracto
  only sees the pictures. So it never offers to approve "the same change" elsewhere.
- **Decisions stay in the browser until they are submitted.** Submitting sends them all at once, and the server refuses an
  approval that the merge gate wouldn't pass.
- **A review that rejects anything puts nothing new in the baselines.** Its decisions and its note are saved with the run. A
  screenshot with a new failure counts as rejected, and so does one that was rejected earlier and that the review leaves out.
  The terminal saves each decision straight away, and a decision there that takes back the last rejection also puts the
  waiting approvals in the baselines. If the review rejects a story that was approved in the terminal, its earlier baseline
  comes back, as with `refracto reject <story>`. `decisionOrder.test.ts` checks these rules for every order of decisions.
- **A required reviewer holds the approvals back.** The hosted dashboard saves who was asked in its database, by pull request, so
  the next run asks them again. What they said is saved in the run, together with its decisions, so two people who answer at
  the same moment can't overwrite each other. The run commits nothing until the last required one has approved every picture.
  `answers.ts` has these rules. Until someone has answered, `showOwnDecisions.ts` shows them the pictures as undecided, because
  an approval that is there already is easy to repeat without looking.
- **Whoever rejected something can always change their mind.** Nobody else can lift their rejection, so "Change your review"
  also works after other people have answered. It then takes back everything that this person said, keeps what others said, and
  leaves the baselines alone. Only the last answer can take an approval out of the baselines again.
  `changeInAnyOrder.test.ts` checks that the dashboard always offers everyone a way to agree.
- **A comment that blocks holds back everything that would let the run pass.** That includes changes that approve nothing
  themselves: choosing other reviewers, marking a story as flaky, and taking a rejection back. Refracto works out what the run
  would become before it saves anything (`rehearse.ts`), and refuses with the same message as for an approval. Removing someone
  from the organization always works, and the run then keeps waiting.
- **Someone else's service keeps the notifications, and Refracto keeps the words.** Novu stores who has to hear about what, and
  what they have read. It only gets names, titles, and IDs. The dashboard adds what was said when someone opens the list, and
  leaves out the projects that they can't open anymore. So nothing stays there that was deleted here. Telling people happens
  after a comment is saved, and a service that doesn't answer never stops anyone from commenting. Only `novuMessenger.ts` and
  `novuWorkflows.ts` know Novu.
- **Nobody approves a change they can't see.** When a changed story's approved image isn't on this computer, the app says so
  instead of calling the story new, and the server refuses the approval. `refracto approve <story>` still works, because it
  names the story. Running Refracto on a version without the change, such as `main`, brings the approved image back, because a
  story that matches its baseline has just drawn that image again.
- **Decisions only go to the branch that the run is from.** Baselines are files in the checkout, so the app and the terminal
  save nothing while another branch is checked out. A run without a branch, such as one from a detached HEAD, has to match
  the checked-out commit instead.
- **A failure that is already on main waits for nobody.** Such a story is listed apart, under "Already failing on main". It
  isn't counted, can't be approved or rejected, and doesn't hold back the other approvals. If the story also changed in
  another mode, that change still needs a review.
- **A flaky story waits for nobody either.** It is listed under "Flaky, set aside", with everything that it did this time.
  Someone can still approve or reject its pictures, and then those count like any others. Marking a story is saved straight
  away, and not with the review, because it isn't an approval.
- **A comparison shows what was compared.** For a story that ignores elements, those are the pictures without them, with red
  stripes where they were. So the stripes lie on an empty area, before and after, in every view. When an element made the
  page larger, both sheets go on in the colors at the picture's edge, because its size isn't a change. Lists show the story as
  people know it, and so do accessibility issues, which can be about an ignored element. In a fresh clone, a run on main
  brings back the picture without the elements, so a story that changes after that can be compared and approved.
- **"Open in Storybook" only opens the build of the run on screen.** The hosted dashboard has one for each run. On your own
  computer, Refracto keeps one Storybook, `.refracto/storybook`, and notes in it which run it was built for. A new build
  removes the note first, so a build that fails belongs to no run. In a run without a Storybook the link is turned off and
  says why. While the Storybook is on its way, it says "Uploading".
- **An accessibility issue is one rule in one story**, with every element that breaks it outlined. Baselines remember
  ignored ones the same way.
- **Nobody approves an accessibility issue.** People can only ignore it, and they have to say why, in the app and in the
  terminal. The run keeps the reason with the result of each mode, until someone rejects the issue. The Accessibility tab
  shows it next to the issue, whoever gave it. Baselines only remember that the issue is ignored.
- **The Projects page lists every project that someone can open, by team.** Each team is a block in its own color, with its
  first three projects and a way to all of them. A project in several teams is in each of their blocks, and a team that has
  every project anyway has none. A badge says what a project needs, always one of the same four: "Needs review" when the
  newest run of a branch waits for one, then "Needs a fix" when the newest results were rejected, "Needs setup" before the
  first results, and "Up to date". That is also the order of the projects. A run that is still going, or that couldn't
  finish, doesn't change the badge. The server looks for projects and leaves out the rest of each team, because a team can
  have hundreds.
- **A newer run replaces the one before it.** Once a run has results, nobody has to review the older ones of its branch that
  still wait. They say "Replaced", and open the newest run instead of asking for a decision. People can still look at them
  and comment. A run that was approved or rejected keeps its result, and while the newer run takes pictures or couldn't
  finish, the older one keeps waiting. Nothing about this is saved: it is worked out from the branch's runs. The bucket has
  an empty object for each run in `run-branches/<hash of the branch>/`, so that takes one request, however many runs other
  branches had since. The server takes no more decisions on a replaced run, not even from a page that was open before. Decisions that someone hasn't sent
  yet move to the newest run, for every picture that is exactly the same there.
- **A run stops waiting once its pull request is merged or closed.** It says "Closed", and takes no more decisions, just like a
  replaced one. The server has no account to follow pull requests with. So it looks with the account of whoever opens the
  runs, with one request for all branches that wait, at most once a minute. The run keeps the answer, so the Projects page
  and the terminal don't have to ask. When someone opens the pull request again, the run waits again. A branch can go on
  after its pull request, and what it changes then waits as usual. Without an answer, every run stays as it is.
- **The list of runs leaves out replaced ones.** The newest run of the branch stands for them, and a link to an older one
  still opens it.
- **A new project starts with what someone worked on last.** The page chooses the newest repository that they can push to, and
  its first Storybook without a project. Everything that is missing before that is a page of its own: an organization to
  create it in, the connection to the code, and an account that lets Refracto in. What someone chose is in the address,
  so it is still there when they come back from GitHub. When another organization already has the project, the page says
  so, but not which one.
- **A new project waits on a page with its workflow.** The page writes the whole file, for the folder and for the machines
  that someone chose. When the repository has the file already, it writes one more job, with the indentation of that file.
  GitHub opens with a new file filled in, but it can't do that with a change, so the app copies the job. The choices are
  in the address, so a colleague with the link sees the same file.
- **The dashboard starts a run on GitHub, and shows it at once.** It starts the workflow for a branch with the person's own
  account, so it takes the same permission as a push. GitHub answers with the number of the new run. The ID of a run in
  Refracto comes from that number, the attempt, and the time, so the dashboard can save the run right away under the ID
  that its results will have. GitHub only starts a workflow by hand when the file says so, on the main branch and on the
  chosen one. New files do. For older ones, the app opens a pull request with that line. Running again is the next attempt
  of the same workflow run, which GitHub offers for a month.
- **Every price that the app shows can be explained.** The page only calculates from published price lists: Refracto's plans and
  those of Chromatic. The calculation opens below them, with the runs, the stories, and the plan. GitHub's machines and
  someone's own cloud have no amount, because their bills depend on things that Refracto can't see. The page only says
  who sends them. The runs are last month's pushes. Each file with stories counts as 6 of them, the median of seven large
  open-source projects, and people can enter their own numbers. `prices.ts` has both lists. When Chromatic's is older than
  90 days, the app stops comparing and only links to it.
- **What isn't built says so.** A source throws `NotImplementedError`, the server answers 501, and the app shows a message.

## Baseline identity

A baseline is found by five values: **project, story ID, mode, browser, and capture environment**. One key's image
never overwrites another's, and a story passes only against a baseline with exactly the same key.

The capture environment is measured, not declared. At the start of a run, Refracto renders a small built-in test page
(text in each generic font family, a gradient, a shadow, and a rotated edge) and hashes the pixels. The environment ID
combines the OS, browser version, and that hash, for example `windows-chromium-151.0.7922.34-8ce6794d`.

Two machines share baselines only when they render the test page identically. A different font set, OS text renderer, or
browser flag gives a different ID.

**The cost of this choice:** a browser upgrade, or an OS update that changes text rendering, starts a new environment
whose images all need approval. A developer's PC and a CI machine will usually be two environments. The team gates on one,
usually CI.

### After a browser upgrade

Asking a person to approve thousands of images invites a bulk approval that hides a real regression. So while a story has no
approved image in the current environment, Refracto also compares it with its newest approved image from another environment,
**as a review aid only**. That environment must have the same OS and browser.

This is decided story by story. It lasts until the story's image is approved in the current environment, however many runs,
partial approvals, or further upgrades happen first. A story that no environment has approved is simply new.

1. The run fails with exit code 1 and says why, for example: "Chromium changed from 151 to 152. 940 of 1,000 stories look
   the same as before. 60 look different."
2. `refracto review` shows the stories that look different first, one at a time, largest difference first. Each needs its
   own decision.
3. One confirmation then approves the stories that look the same. Issues that were ignored in the previous environment stay
   ignored, because a new browser version doesn't make them new.
4. Approving writes to the new environment's manifest. Runs pass or fail against that manifest alone, except for failures: a
   story that failed on main in the previous environment is still known to fail, until the new manifest has the story.

`refracto approve --all` leaves out the stories that look different, and those whose old image isn't on this machine, so nobody
can approve them without naming them. It still approves changed, removed, and simply new stories, except a changed story whose
approved image isn't on this machine and a new story whose two captures disagreed.
Upgrading the browser in its own pull request keeps upgrade differences apart from design changes.

## Where data lives

| Data | Location | In git? |
|---|---|---|
| Images, named by the SHA-256 of the PNG file | `.refracto/images/`, or `images/` in R2 | No, unless a team commits its local folder |
| Small copies of images wider than 640 pixels, as WebP | Beside the images, or `previews/` in R2 | No |
| Baselines, with a file for each component: one sorted line per story and mode, with its image hash, its ignored accessibility issues, and how it fails on main | `.refracto/baselines/<environment>/<component>.json` | Yes |
| [What runs let pass](#what-a-projects-runs-let-pass) | `.refracto/settings.json` | Yes |
| Run records and review decisions, in [small files](#how-a-run-is-saved) | `.refracto/runs/`, or beside the images in R2 | No |

In R2, each project has a folder of its own, `<organization>/<project>/`, and the folders are inside it. `projectObjects`
limits a store to that folder. The code that reads runs, images, and Storybooks only gets the limited store and never learns
where it is, so it can't mix up two organizations. Two projects with the same picture each keep their own copy. Sharing
it would cost less, but then anyone who knows a picture's hash could open it from another organization.

A farm works the same way. The address of every request names the project, and the farm compares that with its own list of
projects and with the repository that GitHub signed for. Its machines only reach the folder of their own project, and a run
can only be found in the project that started it.

### How a run is saved

A run can have hundreds of thousands of results. So its results are on pages, and a small file says which ones:

| Folder | What is in it |
|---|---|
| `run-records/` | One JSON file for each run, with everything but its results. The newest one comes first |
| `run-slices/` | Compressed pages with 250 to 500 results or 2,000 short lines each, and the indexes that list them. The hash of its content is the name of a page |
| `branch-runs/`, `pull-request-runs/` | An empty object for each run of a branch or a pull request |
| `started-runs/` | Runs that still take pictures |

- **A run has two lists of pages.** One has the stories that someone can decide about. The other has the settled ones: they look
  as approved, nothing about them is new, and no decision changes that. Most pages of the dashboard only read the first
  list, so they take as long as the run has changes, and not as long as it has stories. The small file also has a page
  with a few settled stories, which stand for the others in previews.
- **The small file counts the results of each kind.** Two results are of the same kind when every decision means the same for
  them. For example, both have a new picture that nobody has decided about. Even a run with 200,000 results only has a few
  kinds. An index has the same counts for the pages behind it. So a decision can check one result of each kind instead of
  all of them, and then only reads the pages that it changes.
  A kind doesn't have the text of a reason to ignore an issue, only which reasons for the same result are the same. The
  small file then stays small, however many reasons and reviews a run has.
- **Each story to review has a short line.** It has the story's name, its picture, its open issues, and the kinds of its
  results. The lines are on pages of their own, so a list or a search doesn't read the results. A project's first pictures
  also have a list of all components by name, and so do the stories that a run took from an earlier one. A row in the list of
  runs comes from the counts and these lines, too. It reads the results of only the few stories in its preview.
- **Runs share their pages.** A page with the same content has the same name, so a run only saves the pages that no run
  had before. How long each story took is different every time, so the index has that. The names of the components decide
  where a page starts. One more story then changes one page, and not all pages behind it.
- **A page never changes.** A decision saves new pages for the ones that it changes, and then the small file, but only if nobody
  else has saved it since. Otherwise, it starts again from what they saved. Whoever reads the run in the meantime sees all of
  the decision or nothing.
- **Nothing deletes a page yet.** Another run can still need it.

When several machines share a run, or a hosted dashboard saves it, the results never have to fit into memory together. Each
machine hands over a file with its results in the order of their keys. Refracto reads all of those side by side, checks them,
and writes one sorted file to disk. Only a run that passed those checks is saved. The pages, `report.json`, `junit.xml`, and
the summary all come from that file, a few hundred results at a time. A summary counts every story to review, but only names
the 100 most urgent ones. The comment on a pull request shows 23 of them at most.

During capture, each result goes into a small buffer. When it fills, Refracto writes the contents to a private temporary
file. It sorts the locations by key so that the modes of a story stay together when saving, reporting and writing a part.
The same temporary file mechanism stores values by key. Capture uses it for traces, earlier pictures and the stories in
the `--only-changed` cache. The cache and CI parts store stories, requested files and external responses as lists of
key and value pairs. Refracto checks each entry as it arrives. An unreadable cache causes a full capture. Machines in
one CI run should use the same version.

Workers look up a story’s baseline when they take it. A farm gets its tasks in batches. A full run needs the current
baselines to find removed stories. The plan, keys, current baselines and shared file and host information still grow
with the project.

`refracto run`, `refracto ci merge` and local `refracto status` read the results in slices. The CLI keeps counts and short
lists for logs. For JSON and long status lists it sorts file locations, so a failure on the last page still appears first.
It removes the temporary files when the command finishes or reports an error.

Interactive `refracto review` reads the changed pages to put the questions in order. It keeps references to the original
stories so going back still works after a decision. It reads each story on demand and keeps at most the current, previous
and next views. Each decision updates the saved run. The final counts include decisions made elsewhere during the review.

Keeping the small baseline files in git gives each branch its own baselines, and merging a branch merges its approvals. Two
branches conflict only when they change the same story of a component or neighboring lines. An approval reads and writes the
files of its own components only, so it takes as long in a large project as in a small one. On GitHub, it is one commit,
however many components are in it.

A component's file is named after its part of the story ID. If a name has capital letters or anything else that a system could
refuse, or is longer than 64 characters, the file gets a shorter name that ends in a hyphen and a hash. Otherwise, Windows and
macOS would take `Button` and `button` for the same file. A name that already looks like that gets a hash of its own. When a
component has no baselines left, its file is deleted.

Each file also says when the first picture of its environment was approved. A new file takes that time from another one, because
Refracto looks for earlier baselines in the newest of the other environments first.

## Repeatable rendering

Every capture uses one fixed rendering profile. Changing the profile changes the test page hash, so it also starts a new
environment.

- **Drawing:** software rendering, grayscale text smoothing, sRGB color, fixed device scale, hidden scrollbars and caret.
- **Pages larger than their window:** the page doesn't notice that its picture is taken. Playwright's own screenshot asks
  Chromium to capture beyond the window, and Chromium then tells the page for a moment that its window is 1 × 1 pixels. A
  story that reacts to the size of its window was in the middle of that in its picture. On Windows, code also got
  another font. So Refracto starts Chromium with a
  setting that draws the whole page anyway, and takes the picture without Playwright. Both ways give the same file for a
  story that doesn't react.
- **Time and randomness:** a date that is shown always says noon UTC on January 1, 2026. A date that a story supplies
  itself stays as it is. A time that is measured starts at that moment and counts up, both with `Date.now()` and with
  the number of a `new Date()`. Debounce helpers and charts measure time, and would wait forever if it stood still.
  The clock only starts once the story is drawn for the first time, right before its play function runs. Libraries that
  make up names and numbers often start from the time at which they load, and some stories show the time at which they are
  drawn, down to the millisecond. Both would give every picture other ones. A story that isn't drawn a second after its
  code is there gets a running clock anyway, because it may wait for the time to pass. Code that is loaded later, such as
  a lazy component, sees a clock that already runs. Code that waits for the time to pass would wait forever, so the clock
  also starts after 10,000 looks at it, or 10 seconds. The most looks in six real Storybooks were 929. Only the date
  stands still:
  `performance.now()` and the times that the browser gives to animation frames and events keep running together.
  `Math.random` and `crypto` give the same numbers and IDs in the same order every time. Timers stay real, because
  play functions and axe need them. Refracto doesn't use Playwright's fake clock: it replaces timers, and made each
  axe run about 500 ms slower.
- **Fake clocks:** a story can replace the page's timers, for example with Sinon, and leave them like that at the end. Refracto
  keeps the browser's own from before any script runs, and waits only with those. The accessibility check gets them, too.
- **Place:** the language is `en-US` and the time zone is UTC, whatever the machine uses.
- **Motion:** reduced motion is on. CSS animations are finished before the screenshot, and endless ones are taken off.
  One that its story holds at a moment of its choice, such as a spinner halfway through its turn, stays there. An
  animation that changes nothing is a timer, so Refracto stops it instead. Fluent uses one to close a message after a
  while. A GIF, or another image that moves, shows its first frame.
- **Content below the window:** with `content-visibility: auto`, the browser leaves out what nobody has scrolled to yet. The
  picture shows the whole page, so Refracto draws all of it. What sticks out of such an element stays cut off.
- **Videos:** a video keeps its size and place, and shows its poster. Without one, it shows its first frame. If it can't be
  played, it is a gray area with a play icon. See [Videos](#videos).
- **Readiness:** wait for Storybook's `storyFinished` event, then for fonts, images, and any request that is still running, and
  until the page has stopped changing and the browser has nothing left to do. A framework can work on the next version of a
  page for half a second before any of it shows up. What shows up then still has to go through the stabilizers, so a page
  only counts as still once they have run without anything new appearing. If the page changes while it is drawn, Refracto
  waits and draws it again.
  The page can't show that a chart is still building up on a canvas, or that a timer is about to change something. So Refracto
  also waits until nothing has been drawn on a canvas for 100 ms, and until no timer of 1 second or less is running. It stops
  waiting after 3 seconds and 2 seconds, because some pages never rest. For the same reason, a page that changes all the
  time, such as a number that counts up, gets about 3 seconds to come to an end.
  Storybook also waits a fixed 100 ms per story unless the browser's name includes `StorybookTestRunner`. Refracto adds that
  name inside the page, so Storybook pauses animations instead. That cut each capture by about a third. It also plays them
  backwards, so once finished, they would show their first frame. Refracto gives them their own direction back first.
  A project can look for the same name, for example to be stricter in its tests, and would then show something else than
  people see. So the name is only there at the moment when Storybook looks for it.
- **Isolation:** every story gets its own page load and clean browser storage.
- **Network:** requests to other hosts are allowed and listed in the report, since they can make captures unrepeatable. When
  one fails, the report and the review app say so, because the changes in that run may not be real. The same goes for a host
  that still hasn't answered when the picture is taken. Once a story has finished, Refracto waits for a request for at least 3
  seconds.

Refracto captures a story a second time when it is new, or when it differs from its baseline. The first capture can come too
early: a story that shows what a worker found out has already finished, as far as Storybook can tell. So
the second capture also waits until the page hasn't changed and hasn't asked for a file for 500 ms. After 3 seconds it stops
waiting, because some pages never rest. An unchanged story whose first capture matches never waits for this.

If the second capture matches the baseline, the story passes and is listed as unstable, even if the two captures also match
each other. If the two captures disagree with each other, the story is reported as new or changed, and as unstable. The
second capture counts whenever the two disagree, unless the story failed in it: its image is the one to approve, and
accessibility is checked again on that page. A new story that looks like its approved image from another environment isn't
captured again, because that image has already shown up twice.

A story that fails also gets a second try, unless it already fails the same way on main. Testing Library gives up on an
element after one second, which a busy computer can need for the page alone. The second try waits for the page to settle too.
It also leaves Storybook its 100 ms. A story that changes its own args with `useArgs` draws itself again shortly after it was
drawn, and without that time, Storybook has already closed its hooks. If the second try works, its picture counts, and the
story is listed as unstable.

**A story can still break after it finished.** Storybook says that a story finished as soon as it is on the page, but a part
of it can load later, such as a video player. If that part breaks, Storybook shows its error in place of the story. So
Refracto asks again right before it takes the picture. Otherwise, the error would be saved as the story's approved image.

**Chromium can refuse a picture.** On a busy machine, it sometimes has nothing drawn yet, and says so within milliseconds.
Refracto asks up to six more times. It waits 50 milliseconds first and then twice as long each time, three seconds in all.

**A page that hangs never holds up a run.** Every step that waits for the page has a time limit, also the ones after the
picture was taken and the ones that get the page ready for its next story. When a page stops answering, a new one takes its
place, and the story gets one more try. If that one hangs too, the story fails, and the run goes on.

The second capture costs the most on a project's first run, where every story is new. In 44 captures of a real app's stories
it added 56% to the time spent on stories with accessibility checks, and 84% without them. Later runs only pay for stories
that are new or changed.

That was before the second capture waited for the page to settle. The wait adds about half a second to each new picture. On
a busy computer, a first run of 183 stories in two sizes took 116 and 145 seconds with it, and 90 and 108 without it.

Two captures of an unstable story can agree by chance. So a changed story is also marked as unstable when one of the last 50
runs on this computer found it unstable with the baseline that it still has. That run either compared the story with this
baseline, or took the image that was then approved. The mark is only a label: the story needs review with or without it. It
goes away once someone approves an image whose two captures agreed. Refracto reads the earlier runs only when a story changed
and its captures agreed.

**Differences that are too small to see don't count.** Ignoring them is why Refracto compares with `pixelmatch`. Its tolerance
is 0.01, which is about two of the 255 steps of a color, and less near black. At 0.02, five steps would go unnoticed, and the
grays `#fafafa` and `#f5f5f5` are only that far apart. Smoothed edges count like everything else, because leaving them out can
hide a small real change. So can passing every part of a picture that is 99% similar: a dot in a line of text then goes
unnoticed.

Each story is compared with its approved image, not with the last capture, so small differences can't add up unnoticed. In the
same environment an unchanged story almost always draws exactly the same pixels anyway. The
[benchmark](benchmark.md#the-same-pixels-every-time) has the counts. Comparing two large images can take 0.1 seconds or more,
so it runs on separate threads and doesn't hold up captures.

These made Chromium draw the same page in slightly different ways, and the rendering profile rules each one out:

| Cause | Answer |
|---|---|
| The page was still changing | Wait until it is still and the browser is idle, as above |
| On a busy page, content appeared after the stabilizers had looked for it. A picture over 1 MB (width × height × 4 bytes) was then drawn a moment later than the rest, so it was missing, or it was shrunk from another size | Run the stabilizers again until nothing new appears |
| Parts that were drawn while the page changed were a step of color off | Draw the whole page again once it is still |
| A picture that is shown in two sizes was shrunk from its other size | Hide pictures until all of them can be drawn in the page's order, on one thread |
| Drawing code that suits each processor rounds colors differently | Turn that code off |
| Fluent's focus helper moves a hidden element 130 ms after a story has finished. Chromium then draws the page in other pieces, and the edge of a piece changes how slanted lines are smoothed | Wait for short timers |
| With reduced motion, Fluent's panels still start 10 pixels away for one frame. A menu that opened in that frame stayed 10 pixels too high | An animation that is over by the next frame shows its end from the start. This covers the ones that a script starts with `element.animate()`, not those in a stylesheet |

A screenshot always covers the whole page, so that nothing outside the component goes unnoticed. For a small component most
of that is empty, so after each screenshot Refracto also records which part of the page the story draws on. The review app
shows that part, together with everything that changed, and leaves out the empty rest. The comparison itself never does.

A page can also be very long: one story of a real app was 26,000 pixels high. A card then shows the part around the first
change, and the comparison fits the width of the page and starts at that change.

When a story fails, Refracto still takes a picture of what the page showed at that moment. The picture is only there to
look at. It is never compared, and nobody can approve it.

### Stabilizers

Everything that Refracto does inside the page to make a picture repeatable is a stabilizer: one small object in a file of its
own. `engine/stabilizers/list.ts` names them all. To add or remove one, change its line there.

```ts
interface Stabilizer {
  beforePage?(): void // before any of the page's own scripts
  whenFinished?(): Promise<void> | void // after the story, and again until the page has stopped changing
  beforePicture?(): Promise<void> | void
  isStill?(): boolean // false when the story undid what this holds in place
  whenChanged?(): void // takes back what beforePicture did
  beforeAccessibilityCheck?(): Promise<void> | void
}
```

The engine keeps the loop around them, and nothing in it knows what a stabilizer does:

```text
open the story                      beforePage
wait for Storybook to finish it
wait until the page is still        whenFinished, in every round
draw it                             beforePicture, then isStill
  it changed meanwhile              whenChanged, then wait again
take the picture
check accessibility                 beforeAccessibilityCheck
```

- **Order:** in each moment they run in the order of the list, and each one waits for the one before it. Timers come
  before animations, and animations before fonts, images, and videos, because a component can show more of those once an
  earlier one has ended. Canvases come after them, because a chart can wait for its data or its font. The redraw comes
  last, because it draws what all the others have changed.
- **A project's own** go into the `stabilizers` setting under a new name, and `false` turns a built-in one off. They come after
  the fixed date, numbers, and IDs, and before the redraw. What they change before the picture doesn't count as a change of
  the story. An error or a timeout names the stabilizer. Only one in an endless loop has no name, because the page can't answer.
- **Sent as text:** Playwright sends the functions to the browser, so each one has to work on its own. One that uses
  something else from the config file fails there, and the error names its stabilizer. The same text goes to every worker and
  to the container.
- **Earlier results:** Refracto hashes the code of its own stabilizers, and what a project turned off or added. When that
  changes, `--only-changed` captures every story, and no earlier accessibility result is reused. The environment stays the
  same, because the test page doesn't use stabilizers. So the approved pictures still count, and a story that looks different
  is reported as changed.
- **What happens only for the picture:** the text cursor is hidden and endless animations are taken off right before the
  screenshot, also inside iframes. Both come back after it. These two built-in stabilizers only turn that on, and a project's
  own can't.
- **Not a stabilizer:** the language, the time zone, reduced motion, and the launch flags belong to the browser, not to the page.
  They stay in the rendering profile.

Stories can ask `isRefracto()` whether they are being captured. It looks for something that Refracto leaves in every page, so
it also works inside an iframe. Its entry, `@better-apps/refracto/story`, is the one that a project's stories import. It imports
nothing but types, so none of Refracto's other code ends up in their Storybook.

### Videos

Refracto leaves videos alone until the story and its play function have finished, so a play function can start one and wait
for its events. Then it stops each video. The accessibility check sees the page without the changes made for the picture.

Chromium plays H.264, VP8, VP9, and AV1 here. It refuses HEVC, MPEG-4 Part 2, and Theora right away, just like a missing or
broken file. Those videos show the gray area, unless they have a poster. A video that neither loads nor fails gets the gray
area after 3 seconds.

A video looks different from one capture to the next for more reasons than its time:

| Cause | Answer |
|---|---|
| Chromium drops the first frame when it comes too soon after another one | Keep asking the browser for the next frame, so that it tries again |
| A video that never moved is sometimes blank | Go to its start once, even if it is there already |
| The loading ring of Chromium's controls keeps turning after a video has loaded | Hide it |
| The controls fade out while a video plays | Take them away for a moment, which ends the fade |
| The time bar shows how much of the file has arrived | Draw a plain bar |
| The first frame arrives after the gray area was drawn | Keep the frame hidden |
| Some components start a video again when it stops | Ignore `play()` once the story has finished |

The request for a long video never finishes, because Chromium loads only its start. So Refracto doesn't wait for that request,
only for the first frame.

### Ignored elements

A developer marks an element with `data-refracto-ignore` or the class `refracto-ignore`, and nothing in it counts as a change.
This is only possible in the code. The dashboard shows it, but nobody can ignore anything there.

Refracto takes the picture as always. If the story marks something that can be seen, it takes a second picture right after,
with the marked elements invisible, and compares that one. The first is the one that people approve and that lists show.

- **Why a second picture:** a run on main starts without the approved pictures and draws them again. It can't do that for a
  picture with a clock in it. So a comparison that only skipped the clock's area would find nothing to compare with, and
  every run on main would ask for a review. The picture without the clock is the same every time.
- **Not a stabilizer:** those change the page before its picture, and the picture that people approve should show the element.
- **Moving and growing:** neither picture has the element, so it doesn't matter where it was. Everything keeps its place, so
  whatever the element pushed aside still counts. So does whatever else grows with it, such as the border of a card around
  it, or a page background that depends on the height.
- **A larger page:** a long marked list makes the page larger than the window. Refracto measures the page once more without
  the marked elements, and cuts the second picture to that size. It never cuts it below the window, and only when nothing
  but empty page is lost. So empty space that something else adds isn't noticed while the rest of the page fits its window,
  as in every story that fits its window.
- **Under the element:** its area in the new picture is also left out, along with what is behind it.
- **Approved before something was marked:** there is only the whole picture then. Refracto compares the whole pictures, and
  leaves out the element's area in the new one. A run on main can't draw that whole picture again once the element shows
  something else, so such a run asks for a review.
- **Marking more needs no review:** a story also passes when it marks something new, even the whole page. Only the diff of its
  code shows that. `passesWithoutReview` in `engine/looks.ts` decides this, and nothing else does.
- **One capture is enough:** a story that differs only in marked elements counts as unchanged, so nobody captures it again.
  It keeps its approved picture. Two captures that differ only there agree with each other.
- **Finding the elements:** Refracto follows the page the way it is drawn: into open shadow roots, and from a slot to what a
  component puts into it. There is one box for each line of text, cut off where a scrolling container cuts it off. An element
  with `display: contents` has no box, so its text is measured instead. What can't be seen is left out. A run saves at most
  100 areas and joins close ones above that. The comparison uses all of them.
- **Making them invisible:** the same function hides exactly what it found, with a style sheet in each root that needs one.
  They set opacity to 0, and hide the text of an element without a box. When the page forces an opacity on an element, a
  transparent mask hides it instead. That changes no layout, no element, and no focus, so the story doesn't notice. The
  sheets are gone again before axe runs.
- **What it can't do:** content that CSS adds with `::before` or `::after` to an element without a box has no place that a
  script can measure. If that is all an element shows, nothing is ignored and it still counts as a change. The backdrop of
  a marked dialog stays in the picture. A page that grows because of text directly in an element with `display: contents`
  counts as a change too.
- **What it costs:** one more screenshot for a story that marks something. Other stories only pay for one search of the page.

## Failures that are already on main

A story that fails blocks the merge, unless it already fails the same way on main. Blocking every branch for the same broken
story teaches people to ignore the check. In five saved runs of a real project, the same 14 stories failed on main and on all
four branches.

`refracto failures record` records the failures of a run on main in the baselines, like ignored issues. They reach the
other branches the way approved images do, through a commit and a merge. The alternative was to look up the latest run on main,
but CI has no earlier runs, and the answer would change without a commit.

- **The error has to match.** The baselines hold the kind of failure and its message, and a different one is a new failure.
  Refracto leaves out the parts that vary between runs or builds: times, ports, stack lines, generated IDs and class names, and
  the copy of the page that Testing Library adds. It keeps at most 2,000 characters.
- **Only a run on `main` or `master` can add to the list.** On another branch, `failures record` saves nothing and says why.
  Otherwise a branch could wave its own failures through.
- **The list shrinks when stories are fixed.** `failures record --all` replaces it with what fails now, and approving a
  picture of a story that no longer fails takes the story off it. A run on main says when the list is out of date.
- **Known failures stay visible.** The terminal, both report files, and the review app list and count them apart from new
  failures. In JUnit they are skipped tests.
- **Strict accessibility still blocks.** A story with `test: "error"` allows no issues, on any branch.

The gap: whoever can commit to a branch can also edit its baselines. A pull request shows that change, as it does for images.

## Flaky stories

Some stories change or fail now and then, although nobody touched them. Someone can mark such a story as flaky in the review
app. The mark is part of the story's baselines, in every mode that has one, so it is reviewed, committed and merged like an
approval.

- **A changed picture or a failure in a flaky story doesn't block the merge.** The most common flaky story is one whose
  interaction test sometimes fails, so leaving failures out would miss the point.
- **New accessibility issues still need a decision.** They come from what the story contains, and rarely from timing. So
  does the removal of the story, or of one of its modes. The review then opens on that mode.
- **The approved picture stays the same until someone approves a new one.** Every run still captures the story and compares
  it. Someone who changed it on purpose approves the picture in the review app, and the story stays flaky. Ignoring only its
  new issues doesn't approve the picture.
- **A rejection counts.** Someone who rejects the picture of a flaky story sends the run back, because they looked at it and
  said no. Marking a story that was already rejected takes the rejection away, for everyone who rejected it. When a run
  only waited for that, it's approved right away. A failure in a flaky story can't be approved or rejected, because there is
  no picture to decide on.
- **The mark only covers modes that have an approved picture,** here or from an earlier environment. Without one, a story
  that never worked would pass. So a new story can't be marked, also when it fails before its picture is taken, and
  neither can a removed one. The review app and the code that saves the mark both check this.
- **A mode that was added later needs a decision,** and a failure in it blocks the merge. Once its picture is approved, a
  change in it needs a review until someone marks the story again.
- **Any branch can add the mark,** unlike a known failure. A person decides it by name, and the pull request shows it.
- **It outlives a browser upgrade.** Until the story has a baseline in the new environment, the mark from the newest earlier
  one counts.
- **Flaky stories stay visible.** The terminal, both report files, and the review app list or count them apart. In JUnit they
  are skipped tests.

"Unstable" is something else: Refracto itself saw two captures disagree. That is only a label, and the story still needs a
review, unless [the project's settings](#what-a-projects-runs-let-pass) say otherwise.

## What a project's runs let pass

Three settings are in `.refracto/settings.json`, in the project's folder:

| Setting | Without the file | What it does |
|---|---|---|
| `ignoreBelowPercent` | 0 | A change that covers a smaller share of the picture passes |
| `flakyAfterRuns` | `null`, for never | A story that was unstable in this many of the last 50 runs counts as flaky |
| `blocksNewIssues` | `true` | New accessibility issues need a decision |

- **They are in git,** like approvals. So a change to them is reviewed, belongs to its branch, and can be reverted. The
  dashboard opens a pull request with the person's own GitHub account. The project's folder already has `.refracto`, and
  `refracto.config.ts` is code, which nothing should rewrite.
- **A run applies them after it has compared everything** (`applyChecks.ts`). What it saves for `--only-changed` is from
  before that, so a story that only passed because of a setting is captured again next time, and a stricter setting works at
  once.
- **A small change never moves the approved picture.** Every run compares with the same one, so small changes that add up
  need a review once they are large enough together.
- **Only a story with an approved picture becomes flaky by itself,** as when a person marks it. Nothing is written to the
  baselines, so the story stops being flaky when it has behaved for long enough.
- **The last 50 runs are those of the main branch,** and the one that is looking. On someone's own computer, they are the
  runs there. `cache/unstable.json` has them, because CI keeps no run records. Runs of a few named stories don't count.
- **Issues that don't block are still listed,** with those that the project had already. A story with `test: "error"` allows
  none, whatever the settings say.

## Publishing the Storybook

The workflow that saves a run also saves its Storybook in R2, and the dashboard's Worker shows it. People can open it
[while pictures are still being taken](#two-workflows-at-the-same-time). An earlier version of this design chose Cloudflare Workers Previews. The dashboard now has its own Worker and sign-in, and reusing those is simpler: there
is no second product to set up, no other tool in CI, and the same people get in.

| | R2 and the dashboard's Worker (built) | Workers Previews |
|---|---|---|
| Extra setup | A second address for the Worker | Wrangler in CI, and Cloudflare Access |
| Who gets in | Whoever can see the repository on GitHub | Whoever the team's Access rules let in |
| Addresses | One for each run | One for each branch and commit |
| Cost | Storage, and a Worker call for each file | Requests to static files are free |
| Link lifetime | As long as the user keeps the files | The latest 100 builds of each branch, in the 100 most recently used branches (500 on paid plans) |

- **Another address than the dashboard's.** A Storybook is code. On the dashboard's address, it could approve changes as the
  person who opens it. The Worker refuses to start when both addresses are the same.
- **Only people who can push to the repository can put code on that address.** All runs share it, so a script in one Storybook
  can read every other one that the same browser may open. The pass doesn't prevent that. So the Storybook of a pull request
  from a fork isn't saved, and the dashboard doesn't open one. Its pictures and results can be reviewed as usual. GitHub says
  whether a run comes from a fork, and nothing in the run itself can change that.
  [An address for each run](#storybooks-of-forks) lifts this limit.
- **The dashboard decides who gets in.** Its link carries a signed pass for one run, which moves into a cookie right away and
  lasts 7.5 hours. The pass also names the project. Whoever uploads a run chooses its ID, so someone could otherwise copy the
  ID of another organization's run and open its Storybook with their own pass.
- **Strangers learn nothing about projects.** Without a pass, the site sends everyone to the dashboard to sign in, whether
  there is such a project or not.
- **Files at the root of the site work too.** A story that asks for `/logo.png` gets the one from its own Storybook, although
  the Storybook is in a folder.
- **Half an upload is no Storybook.** The start page is saved last, and the dashboard only links to a Storybook that has it.
- **Links inside a build are left out.** A link could point to any file on the CI machine.
- **`preview-stats.json` is left out.** Storybook writes it with `--stats-json`, and it lists the project's source files.
- **A build can have 500 MB and 20,000 files.** Storage costs money, and anyone's pull request can bring a build.

### Storybooks of forks

With a star in its address, such as `https://*.storybooks.example`, the Worker gives each run a host of its own, named after
the IDs of the project and the run. Browsers then keep the runs apart, so a fork's Storybook can be opened too. This is off
until someone sets it up, because it needs [changes on Cloudflare](../../refracto-cloudflare/README.md#storybooks-of-forks).

- **Two settings have to agree.** The Worker's address says how Storybooks are shown, and `takesForks` in the project's config
  says which ones are saved. If only one of them is on, nobody can open a fork's Storybook.
- **The addresses are still related.** To a browser, two hosts of the same domain are one site, so it sends one run's cookie
  when another run's page asks for its files. The answers therefore say that no other host may run them, show them in a
  frame, or hold on to their window. The cookie's name starts with `__Host-`, so that no other host can replace it.
- **The dashboard has to be on another domain.** A Storybook could otherwise set cookies for it. The Worker refuses to start
  when the dashboard is below the same address, but it can't know every case: `refracto.example.com` and
  `*.storybooks.example.com` share a domain too.
- **A fork's page can show anything**, such as a false sign-in. Only people whom the dashboard lets in can open it, but in a
  public repository that is everyone with a GitHub account. GitHub asks a maintainer before it runs the workflow of someone
  who is new to the repository.

### If a team wants public links or branch addresses

Workers Previews could be a second way to publish. The rest of this section is what that would take.

When a team passes the branch limit, Cloudflare deletes the branch that was published least recently, with all its commit
links. Baselines and test results are not affected. A team producing many AI-written branches could reach 100 quickly, so the
GitHub Actions adapter deletes a branch's preview when its pull request closes. Then only open branches count.

Cloudflare allows only short, simple names in an address. Refracto lowercases the branch name, replaces other characters with
dashes, and shortens it. A changed name also gets a short hash, so two similar branches can't share an address.

Every address is its own subdomain, so stories from two builds never share cookies or storage. Cloudflare doesn't charge for
requests to static files. A build can hold 20,000 files on the free plan, each up to 25 MB.

**Private by default.** Cloudflare's preview addresses start out public, so Refracto checks instead of trusting the setup.
"Protected" means one thing: a visitor who isn't signed in is redirected to the team's Cloudflare Access sign-in page. Any other
answer, including a 404 or an error, counts as unprotected.

1. Setup creates the Worker with an empty page and protects the whole Worker with one Access rule. Cloudflare documents that
   this covers the Worker's previews. A rule for a specific hostname takes priority over it, so the checks below still matter.
2. The first time a branch is published, Refracto uploads an empty page there and checks the branch address. It uploads the
   Storybook only if that address is protected. Later uploads check the branch address again first.
3. After the upload, it checks the branch and commit addresses. If either one serves the Storybook, it deletes that preview and
   fails the run. A commit address can't be checked earlier, because Cloudflare creates it during the upload.
4. `access: "public"` skips the checks. It must be written in the config.

**Who gets in.** People sign in through Cloudflare Access, using the rules the team sets there. Capture browsers don't need to
sign in by default, because they load the Storybook from the engine through the tunnel.

Loading a private published Storybook in a capture browser is harder than it looks:

- Access service tokens are sent as request headers. Cloudflare accounts whose Zero Trust setup dates from October 5, 2026 or
  later no longer get a sign-in cookie in return, so every request needs the headers.
- Adding headers to every request would also send the token to other hosts that a story loads files from.
- Adding them only for the Storybook's address uses Playwright's request routing, which turns off the browser cache. Each story
  would then download the full 2.6 MB again.

The publisher's `authorize` method leaves room for an answer without fixing one now.

## Reviewing a pull request

1. **Find what changed.** A package takes part when it has a `refracto.config.ts`, and it or something it depends on changed.
2. **Build once.** One machine builds the Storybook. The image from `@better-apps/refracto-container` arrives in the meantime.
3. **Capture.** One runner coordinates capture and comparison on the dashboard's farm by default. An HTTPS farm URL
   selects another farm. With `capture-on: github`, GitHub runners start the farm image locally and split large runs
   into parts. Standalone setup writes this setting explicitly.
4. **Join the parts.** `refracto ci merge` checks that every planned story has exactly one result, because a story that nobody
   captured would otherwise pass. The check fails while something needs a review.
5. **Save the run.** A second workflow runs at the same time. It sends the Storybook to the dashboard API as soon as it is built, and the
   run and its images when they are done. It links to both from the pull request, with two statuses and one comment, which
   every later run updates. The comment first says "Taking pictures". Then it shows the stories to look at, the most urgent
   first, and the first few with their pictures before and after. At its top is a card that says how the run is going,
   and leads to the run and to its Storybook. All of these images come from the dashboard, which opens them without a
   sign-in, because GitHub loads them that way. The card's address holds the run's state, its counts, and the commit,
   and nothing else, so nobody can use it to show words of their own. Anyone who has a picture's address or hash can see
   it, so in a public repository the approved pictures are public too.
6. **Approve.** In the dashboard, or on a computer with `refracto run` and `refracto open`. Either way the approval becomes a
   commit with the new baselines, which starts the check again.

**Forks.** The first workflow has no secrets, so anyone's pull request can run it. GitHub runs the second with
code from the default branch. The dashboard checks the publishing job's GitHub identity and writes to R2 through its
own binding. Neither workflow receives R2 keys. The publisher treats pull request results as data. GitHub says which branch and
commit they belong to, and every run gets a new ID, so none can replace another. Refracto checks every value in a part, and
refuses approvals, links that run code, and values it doesn't know, such as a new status. One bad value could otherwise keep
the dashboard from showing any run. It drops fields that it doesn't know, so a pull request that adds one to the results can
still be reviewed. The dashboard shows the new field's data once that pull request is merged. A run of more than
1,000,000 characters is refused too, by the limit for runs from forks. That is
enough for about 1,250 stories. What the parts only have for joining them doesn't count. A fork's Storybook is code and not data, so it
[isn't published](#publishing-the-storybook).

### Two workflows at the same time

GitHub has an event for a workflow that starts when another one has finished, and that was too late for the Storybook: it
was built after a minute and a half, and could be opened after three to four. A job in the first workflow can't publish
it either, because that workflow runs the pull request's code, so it must never see the keys.

So the second workflow starts together with the first one, on `workflow_run` with `in_progress`. GitHub takes it from the
main branch, as before. `refracto ci follow` waits there for what the first one uploads, and treats it as data. While the first
machine builds the Storybook, the second one installs Refracto. This changes nothing about the first workflow, and the
review is there sooner, because everything is installed by the time the pictures are done.

| What happens | What the pull request shows |
|---|---|
| The Storybook takes long to upload | The review doesn't wait for it. "Open Storybook" is added to the comment later |
| The upload fails halfway | "Refracto Storybook" fails and links to the log. The run is reviewed without a Storybook |
| The Storybook can't be built, or nothing that the stories load has changed | No comment and no status. An older comment says "This run didn't finish" or "Nothing to review" |
| Someone pushes again | GitHub stops the first workflow. The old commit's status says that its run didn't finish, and only the newest commit writes the comment |
| No story looks different | "Nothing to review", with "Open Storybook" |
| The dashboard's bucket doesn't answer, or its key is missing | "Refracto dashboard" fails and links to the log. When the results could still be saved, the comment offers the review |
| GitHub doesn't answer | Only the second workflow fails, because there is nowhere else to say it |
| The results can't be saved | The status and the comment say that the run didn't finish, and link to the log. The reason stays in the log, because it can quote what the pull request wrote |

- **After any failure, start the second workflow again.** It goes on with what is missing, and keeps the reviews of a run
  that is already saved.
- **It costs a second machine for as long as the first workflow runs.** GitHub doesn't charge for that in public
  repositories. In a private one, it is $0.006 a minute (December 2026). Starting only when the first one has finished
  would take a minute of it, but the Storybook would come with the results.
- **Asking GitHub every 5 seconds is free.** An answer that says "not modified" doesn't count towards the limit of 1,000
  requests an hour.
- **Later attempts are saved at the end.** GitHub doesn't document that it announces the start of a run that someone
  starts again. If it doesn't, the Storybook arrives together with the results.

**Baselines stay in git**, so an approval belongs to its branch, reverting a change reverts its approval, and there is no
database. The dashboard commits with the reviewer's own GitHub access. GitHub then decides who may push, and the commit names
the person who approved. It never commits to the main branch, and it can't commit to a fork.

## The check in other repositories

Any repository calls the check with one `uses:` line. [Its README](../action/README.md) shows how.

- **A hosted dashboard is a second line.** `.github/workflows/refracto-dashboard.yml` saves the runs, with the stores in the
  project's `refracto.config.ts`. It is a workflow of its own, so that the one that runs a pull request's code needs no
  permission to write and gets no secret.
- **It is a reusable workflow**, because a single action can't start several machines. The source is
  `.github/workflows/refracto-review.yml`, and this repository uses the same file. It needs nothing from here: only GitHub's
  own actions, and the `refracto` command that the project installs.
- **Each release copies it** to a small public repository and tags it with the package's version, as Chromatic does with
  `chromaui/action`. `packages/refracto/action/publishAction.ts` does this. A change to the workflow alone also needs a
  change file for `@better-apps/refracto`, or no release picks it up.
- **One machine does everything for up to 400 pictures.** Starting others takes up to 47 seconds, however many there are. So
  a larger run gets a machine for every 150 pictures, up to 16. `refracto ci parts` decides this.
- **Nothing is stored outside of the CI service.** Its cache keeps the installed packages, the approved pictures, and the
  main branch's results. The main branch never starts from the results. It does start with the approved pictures, because
  nothing draws one anymore when a small change to its story [passed](#what-a-projects-runs-let-pass). Before it saves them,
  it deletes those that neither the baselines nor its own run name.
- **A pull request captures only [what can have changed](#capturing-only-what-can-have-changed).** Only the main branch saves
  its results, so a pull request can't change what another one compares with. When several machines share a run, they all
  restore the results that the first one found.

### Capturing on a farm

A farm captures one run on up to hundreds of machines. It is optional: without one, the build machine captures, which
costs a self-hoster nothing extra. The first farm runs on Cloudflare, in the user's own account.

```mermaid
sequenceDiagram
  participant B as Build machine
  participant C as Coordinator
  participant M as Machines
  participant O as Object store
  Note over B: build and pack the Storybook
  B->>C: open the session and plan the machine count
  B->>O: upload the program and Storybook
  B->>C: confirm preparation
  C->>M: start machines
  M->>O: load the program and current Storybook
  M->>C: report browser measurements
  B->>C: share the selected stories
  Note over C: sends machines home, or starts more
  loop until nothing is left
    M->>C: answers so far, and ask for more
    M->>O: save new and changed pictures
    C-->>B: answers, compressed
  end
  B->>C: close
  C->>M: stop
```

**What is the same everywhere, and what a cloud adds.** A farm only moves files and text. What the machines do is in a
program that each run brings along, which is the same engine as on the build machine. So a farm never has to be updated
for a change to Refracto, and its image only holds the browser, the fonts, Node, Playwright, and a loader of 30 lines. To
support another cloud, write a few things: something that starts and stops containers, a place where one coordinator per run
lives, an object store, and a check of who may use it. `farm/coordinator.ts` and `farm/answerObject.ts` answer all other
questions with nothing but web standards. The client, `farmAt`, is the same for each cloud.

**A stuck answer doesn't hold up a run.** The coordinator answers the build machine at least every 2 seconds, even without
news. After 4 seconds of silence, the build machine asks again, over a new connection. Node's `fetch` would take the same one
again, and a computer needs about 15 seconds to recover that.

**A machine that hangs doesn't hold up a run either.** Each machine says every 5 seconds that it's still there. After 20
seconds without a word, the farm stops it, and another one does its stories. Without that, a run in which enough machines
hang would wait until the cloud ends them, which takes 30 minutes on Cloudflare.

**The pictures are the same.** The machines run the shared image, and each run first draws the test page, because the
processor can differ. All 329 stories of the review app come out byte for byte as on GitHub.

What makes it fast, each measured with the review app's own Storybook on machines with 4 processors:

- **Machines start after upload.** Opening a session only plans the initial capacity. The first successful preparation
  request starts the machines once. They measure browser rendering and load only the current Storybook.
- **Each machine opens one browser when the limit allows.** The farm starts a machine for each configured browser and
  gives extra machines to the browsers with the most work per machine. It starts with planned picture counts, then
  uses expected capture times and available pages for each browser as tasks arrive. When the limit is lower than the
  browser count, the lightest workloads share machines. The farm combines each browser's test page measurement in
  the same order as a local run. Retries stay with machines that have the right browser open.
- **One queue, and the slowest stories first.** Each machine asks for more when it has almost nothing left. While all of its
  pages are busy for long, it gets nothing, because another machine could begin the next story sooner. The farm
  remembers how long each story took, starts with the slowest, and hands out work by expected time. A story that takes
  unusually long is also given to a second machine, and later to a third and fourth.
- **As many pages for each machine as it has room for.** Four of a cloud's processors are usually two real ones. With heavy
  stories, more than two pages only slow each other down. With light ones, four finish 40% more. So each machine measures how
  busy two pages keep it and how much memory they need. It adds two more, during capture, when there is room for
  them and the run still lasts long enough to make up for their start.
- **Nothing waits for the network.** A machine gets its next stories and their earlier accessibility results ahead of time,
  and saves pictures in the background. Everything between the farm and the build machine is compressed, which makes it
  more than ten times smaller. A weak connection had held up a run for 6 seconds before that.
- **The farm gets first what every page needs.** Storybook's own window, source maps, and `preview-stats.json` can be more
  than everything else, and hardly any page asks for them. They follow in a second package after the stories. A machine only
  fetches that one when a page does ask, so such a story looks the same as elsewhere. To say what each story uses, the build
  machine reads all code of the Storybook, which keeps it busy for seconds. It does that once the machines have their stories.
  With `--only-changed`, the result decides which stories they get, so then it only waits until they have the Storybook.
- **What surely changed doesn't wait for other websites.** With `--only-changed`, a story is only left out when the files that
  it loads from other websites are still the same, and asking for all of them can take many seconds. A story with new code or
  settings, or without a usable capture, needs no answer. The machines start with those, and get the
  others that need a new picture as soon as the websites have answered.
- **Pages keep their code.** On Linux, Chromium forgets every file above 3 MB when a page goes to the next story, and then
  reads and compiles it again. An app that Webpack puts into one large file needed 10 seconds of processor time for each
  story. With the limits that Chromium has on Windows and macOS, it needs 2.

**As few machines as fit into 30 seconds.** Each machine needs about 13 seconds of processor time to get ready, so every
one that isn't needed costs money. `farm/machinePlan.ts` decides how many a run gets, from `targetMs` in the config:

1. Before the Storybook is there, the work of the last run decides. Runs of only what changed have a memory of their own.
   A project that the farm doesn't know gets 5 machines.
2. Once the stories are known, their earlier times decide. Machines that aren't needed go home, or more start. While other
   websites can still add stories, no machine goes home. A story's time is the average of its last runs, but scaled so that
   all stories together take as long as in the very last one. Otherwise it takes many runs until the farm notices that
   everything has become faster.
3. During the run, the farm compares how long stories take with what it expected, and adds machines if the run would take
   too long. It knows when they will come, so it never waits for the end to decide. A machine gets several stories at a
   time, and those that it can't have begun yet still count in full.

**What differs between projects is measured.** A fixed number would suit the project it was tried with, and be wrong for the
next one. So the farm measures these in each run, and starts the next run with them:

| What | Used for | In a project's first run | At worst |
| --- | --- | --- | --- |
| How long the code of the whole Storybook takes to start, as a spread, because some machines need twice as long as others | How much of the time is left for stories | Pages that are still starting count with the time they have needed so far. More machines come once that shows | A machine has to spend at least 40% of its time on stories, so it costs at most 2.5 times what the stories alone need. A run that can't be in time with that takes longer |
| How much of the time is over when the Storybook has arrived | How much is left for the machines | 1 second, until it arrives | The first run gets a few machines late. When a slow computer or connection has used up more than half of the time, the run takes longer, because the machines always get 40% of the target |
| How long a machine takes until its browser is open | Whether adding machines can help | 10 seconds, until the first machine is ready | A few machines too many or too few |
| How busy the first pages keep the processors | Whether a machine gets more pages | The same, because each machine measures it for itself | The new pages slow the others down until they have started. That only happens when the run lasts long enough to make up for it |
| How much memory the first pages need | The same | The same | Machines stop. After the second one, the next ones start with half as many pages, in later runs too, until machines have room for more again. The stories that were lost are captured again. One that was on two of these machines goes to a machine with one page, which does nothing else |
| How long the stories take | How many machines there are, and which stories come first | A first guess that every finished story corrects | The first run gets more machines than later ones |

The code of the whole Storybook starts in a page's first story. That takes a second in most projects, but 20 in one whose
build puts 60 MB of code into a single file. Storybook says when that code and the story's own are there, so a slow start is
never mistaken for a slow story. It also has a time limit of its own, three times that of a story. The story's own limit
counts from then.

If the browser fails in a story while several pages are at work, the machine goes on with one page and tries that story once
more. So a machine with too many pages for its memory never makes a story fail.

A story can also stop every machine that captures it. After two, it only goes to machines with one page. When three of those
or five machines in all have stopped, the run ends and names the story. So it never costs more, however large the farm is.

More machines don't always make a run faster. They share the cloud's processors, so many that start a large Storybook at the
same moment slow each other down: 128 machines needed longer for one project than 55. That is the second reason for the 40%.

`farm/simulatedRuns.test.ts` runs the real coordinator with made-up machines and projects that have little in common, such as
one with a very slow start, one whose pages need 2 GB each, and a cloud that needs 25 seconds to start a machine. A rule that
only suits one kind of project fails there.

A new picture is captured twice, but the farm only remembers the time of the first capture. Otherwise the run after a big
change would get far too many machines. The review app in seven sizes has 2,184 screenshots. They took 7.3 seconds on 180
machines. With the target, they take 22 to 24 seconds on 44 to 56 machines. About 60% of the cost is the screenshots themselves, each
with about 1 second of processor time.

**macOS and Windows pictures need machines of their own.** The Linux image already gives people on a Mac or on Windows the
same pixels. Pictures of how Safari, or Windows itself, draws a story can't come from it. They need virtual machines, for
macOS on Apple's hardware, and approved pictures of their own. The baselines already keep each environment apart.

## The hosted dashboard

The same review app, on a Cloudflare Worker in the user's own account. `packages/refracto-cloudflare/src/worker.ts` lists what
to connect to it.

- **Sign-in** is with GitHub, through Better Auth. The session is an encrypted cookie that lasts 7.5 hours, so there is no
  database.
- **For several organizations, WorkOS signs people in**, with GitHub, Google, or a code by email. One setting switches
  between the two. The session is an encrypted cookie here too. It holds a pass that works for 5 minutes, which the
  Worker checks by itself, and a key to get the next one from WorkOS. So a session that ends at WorkOS ends here within
  5 minutes, and most requests don't have to ask. When WorkOS doesn't answer, nobody is signed out. They see no data
  until it does.
- **The page for signing in belongs to the app**, so that page and the app's code open for everyone. They contain nothing
  about a project. With GitHub alone, every other page leads straight to GitHub, which rarely asks anything. So only people
  who signed out see the page, and they stay signed out.
- **The sign-in page asks the addresses under `/auth/`, not a `ReviewSource`.** A source knows about runs, and whoever signs in
  has no project yet. `signInApi.ts` lists the addresses, and `withoutSignIn.ts` answers them on someone's own computer. The
  status says what the page does next: 400 is another try, 410 a new code, 401 the start, and 429 a minute's wait. The page
  it leads to afterwards comes from a link, so `findPage` only takes one of the same website.
- **Someone without an organization gets from the projects to `/organizations/new`.** It is outside the frame with the
  menu, because nothing there works yet. The page also takes the link of an invitation. `newOrganizations.ts` answers it
  on the server. Whoever sets up an organization becomes its first admin.
- **An invitation is open until the person has joined in Refracto.** WorkOS sends the email and lets the address sign in, and
  its link leads to `/invitation`. The table `invitations` keeps the teams, and says who hasn't answered. WorkOS can already
  call an invitation accepted then, because that is the only way in for someone without an account when nobody else may make
  one. The secret from the link is never sent along with a sign-in: WorkOS uses up the invitation when someone comes in with
  another address first. So a row in `invitations` counts for more than the role at WorkOS: `decideOrganizationRole`
  keeps the person out of every page until they join, and the row says when the invitation ends. Only one request at a
  time can work on an invitation, because WorkOS and the database can't change in one step. Otherwise someone could join
  with a role that an admin has just changed. `claims.ts` does this with the column `busy_until`, and the same for
  changing roles, so that an organization never ends up without an admin. A request renews its claim right before each
  change, and stops when it took so long that another request has taken over.
- **A guest has no place in the organization at WorkOS.** Their invitation there names no organization, and the row in
  `invitations` says which project it is for. Joining only adds a row to `guests`, so they are never in a list of the
  organization's people at WorkOS. Making them a member gives them a place in the organization first and takes the row
  away after that, so they can always open the project.
- **People from outside the organization never get anyone's address.** Runs know people by the address that git and the
  dashboard have, and answers used to pass it on. Now `hiddenPeople.ts` takes it out of each run before anything reads it, so
  lists, searches, and filters can't tell it either. In its place is an ID that only the server's secret can make from the
  address, and that is another one in each project. This is only for reading. A change always starts from the saved run, so
  the files stay as they are. A test goes through every address in `handleRequest.ts` as a guest, so a new one is in it, too.
- **A review that needs a connected account is kept in the tab, and sent once.** Connecting leaves the page. `pendingReview.ts`
  keeps the review for ten minutes with its run and its person, and takes it out before it is sent. So a link that says
  "connected" approves nothing, and nothing is sent twice. The server says why it refuses a review with a `reason` from
  `reviewRefused.ts`, and the page offers what helps: connecting, or someone else who can approve. Those people come from the
  saved runs: the last few who approved something, so nobody has to ask the repository who works in it.
- **Who someone is and what they may do are two separate parts.** `SignIn` answers the first question and `ProjectAccess` the
  second, and the dashboard doesn't know how. Today the second one asks the repository: people who can see it can open the
  dashboard, and people who can push to it can review. A dashboard for several organizations asks for the person's role
  instead, and asks the repository only for people without one.
- **Signing in and connecting an account are two separate things.** `withConnectedAccounts` adds accounts at GitHub, and later at
  other services, to any `SignIn`. So someone who signs in with their organization's own sign-in can still approve in
  their own name. A project knows the address of its service, such as `github.com`, and only that account counts.
  Looking at a run needs none, because each run names its approved pictures.
- **Someone who signs in with GitHub is asked right away whether Refracto may save their approvals.** Signing in only says who
  they are. The question comes once in each browser, and "Not now" skips it. Then the first approval asks again. Whoever signs
  in for their terminal gets no question. GitHub's way back leads through the same address,
  `/auth/connections/github.com/offer`, so the server knows whether to go on or to say what went wrong.
- **A connected account stays in the browser**, in an encrypted cookie that only works for the person who connected it. So a
  stolen database holds no key to anybody's code. The price is that people connect once in each browser. A token is renewed only
  when an approval needs it. When GitHub isn't answering, nobody loses their connection. The key for that works once, and a
  Worker runs on many computers. So the database lets one of them renew it, and hands the result to the others for ten minutes.
  The result is encrypted with the old key, which only the cookie has.
- **The settings show which account is connected, and what it can do.** They ask each of the three newest projects whether the
  person can push there, because the dashboard doesn't keep that anywhere. While GitHub isn't answering, a project says nothing
  instead of guessing. "Use another account" has GitHub ask which one, because it otherwise takes the one that is signed in
  there.
- **Its database has only what WorkOS doesn't know about organizations**: projects, teams, guests, and who was removed.
  Who works at an organization, and as what, stays in WorkOS, so there is one place to change it. One function,
  `decideRole`, turns both into a role. The pages, the pictures, and the Storybooks all ask it.
- **The names of people are the one thing that it copies from WorkOS.** The Projects page shows the first three people of each team, and asking WorkOS for
  each of them would take too long. The database keeps the name that someone has when they sign in, and forgets it when an
  admin removes them and no other team has them.
- **The database also knows how each project is doing**: its newest run, what waits for a review, how many stories it has, and
  its pictures. The files of its runs decide, and the database only keeps the result, because nobody can read the files of
  hundreds of projects for one page. After every change, `correctState` works it out again. It looks once more after saving,
  so two reviews at the same time can't leave the older result behind. If saving fails, the review still counts.
- **A list of runs reads no results.** The database has a small row for each run, with what a list shows of it, whoever is
  looking. The files of the runs still decide. A list asks the storage for the version of each run, and `runRows.ts` makes
  the rows that are missing or older than their files. So CI doesn't have to reach the database, and a row can't stay wrong. A
  row also knows which of its pictures were missing. After a list has answered, `catchUp` looks for them, and makes the row
  again once a later run has brought one. The next list then shows it.
  A run in review also has the counts of each person who has started, because everyone sees their own decisions first. A new
  field in `RunBrief` makes rows outdated, so `FORMAT` goes up with it. Lists still show the rows from `OLDEST_SHOWN` on, and
  `catchUp` makes up to 10 of them again after each list, so nobody waits. If a list can't do without the new field,
  `OLDEST_SHOWN` goes up too, and the next visit to each project waits for its rows. A dashboard
  for one project has no database, and reads the runs themselves.
- **The list of runs waits for one thing at a time only where it has to.** It looks for the runs while it finds out what
  someone may do, and gives them to nobody without access. Who reviews the runs and which pull requests have ended are
  asked at the same time. The names of started runs say when they started, so it reads only those from the last two hours.
  Working out the project's saved state comes after the answer.
- **Every answer with data says how long its steps took**, in a `server-timing` header that the network tools of any browser
  show. It has fixed names such as `rows` or `pullRequests`, when each step started, and nothing about people, projects, or
  addresses. A refusal doesn't have it, because its steps would tell whether there is such a project. Times on Cloudflare only
  move on while a step waits for something else, so pure computing counts as 0.
- **The Library, the Accessibility page, and the search read one run.** That is the newest one of the main branch, because it
  shows the project as it is now. `findMainRun` finds it however many other runs came after it. What the other runs say about a component is in the table `component_changes`: which of its
  stories still wait for a review, and the first change that someone approved. A row there is made together with the row of
  its run. The weekly numbers of the Accessibility page come from the rows of the runs, and `describeRunChanges.ts` works out
  the rest. Someone can review a run that is older than those of the list, so saving a run also renews its rows.
- **The Projects page finds new runs by itself.** CI saves a run straight into the storage and can't reach the database. So the
  page answers with what the database has, and then the server lists the runs of the projects that this person can open. A list
  has each run's version, so this takes one request for each project and reads no run. Only a project with other versions than
  last time is worked out again. One look checks up to 200 projects, those that wait the longest first, and each one once a
  minute at most. A check that fails is repeated later.
- **The page asks twice, so its numbers are never from the visit before.** The first answer has the saved states and comes at
  once (`check=never`). Then the page asks again, and that answer waits for the look at new runs (`check=before`). The first
  question leaves the look to the second, because a project that was just checked isn't checked again for a minute. The cards
  take in the new states where they are, and only the next visit sorts them again, so nothing moves under someone's pointer.
  Without `check`, as from the command line, the look comes after the answer.
- **The Projects page takes one trip to the database**, about 50 ms for an organization with 1,000 projects and 40 teams
  on a laptop. Only the first three projects of each team go to the browser.
- **Every address names its project**, as in `/projects/<id>/runs/<run>`. The dashboard finds the project first, then asks what the
  person may do there. Only then does it open the project's files, through a store that ends at the project's folder.
  The organization isn't in the address, because the project says which one it belongs to. An ID says nothing about the
  project and is too long to guess. A project that someone can't open and one that doesn't exist get the same answer.
- **The database refuses to mix organizations too.** A team and its projects have to belong to the same one, so a
  mistake in the code can't give one organization's project to the other's team.
- **Only admins change what a project is called and who can open it.** Others in the organization see both, but only the
  names of the project's own teams, because another name could tell about a project that they shouldn't know. Guests,
  and people who come through the repository, get neither. `projectDetails.ts` answers this. The computer that saves a
  change uses it right away, and the others within a minute. Someone who loses the project this way can look for five
  more minutes, but can't review.
- **Only admins make, change, and delete teams, but everyone can leave their own.** Someone else sees a team when they are in it, or
  when it has a project that they can open. A deleted team asks what happens to the projects that only it could open: they stay with the
  admins, or open to everyone in the organization. Both happen in one step, so no project is ever open to nobody by
  accident. `organizationTeamPages.ts` answers this.
- **The app loads again for another project**, instead of switching in place. So nothing of the first project is left in memory.
  What the browser keeps, such as an unfinished review, is saved for each project, because two projects can have a run of the
  same ID.
- **A project shows its newest 30 runs.** They are enough for a few weeks. The history of a component and the weekly
  numbers of the Accessibility page look further back.

## Finding the Storybooks in a repository

Someone who creates a project picks a repository, and then one of its Storybooks. `RepositoryList` lists the accounts and
repositories that the person can see, and `findStorybooks` finds the Storybooks in one. The GitHub adapter only needs the
permission to read contents.

`findStorybooks` reads the list of files, each Storybook's settings, and its `package.json`. It never runs any of the
repository's code. A folder is one project, even when it has settings for several versions of Storybook.

**The number of story files is left out unless it is certain.** Many projects put their list of stories together with code,
so only a build knows it. In a trial with 20 large open-source projects, a guess from the written paths was as far off as 11
instead of 125. Now it counts only when the settings spell out every path and nothing can replace
the list afterwards, such as shared settings behind it or a function of the project around it. Two of those projects publish their Storybook, which has 78
story files where Refracto counts 78, and 252 where it counts 253.

**The settings are other people's files, so none of them may keep the server busy.** A regular expression for a pattern with six
stars took 28 seconds for one path. So `pathPattern` matches paths itself, and each part of a pattern looks at each place
in a path only once. A repository whose patterns still need more than 10 million steps gets no number. The largest
of the 20 projects needs 3.6 million.

GitHub cuts off the list of files of a very large repository, as it does for Kibana. Then Refracto reads each folder on its
own, four at a time, because these answers would fill the memory of a Cloudflare Worker otherwise. Kibana, with 143,000 files, takes
about 20 seconds.

Where Refracto finds no Storybook, someone can point at its folder. `listFolders` makes the folders from the same list of
files, one level at a time. The server keeps that list for a minute, for the same person only, and still asks each time
whether they can open the repository.

[`newProjects.ts`](../../refracto-cloudflare/src/newProjects.ts) answers the page on a hosted dashboard, and saves the project:

- **It takes a role in the organization and write access to the repository.** Admins and reviewers can create projects.
  Without write access, nobody could add the workflow.
- **Only admins can choose teams that they aren't in.** Others don't see those, because a team's name can tell about a project
  that they shouldn't know. An admin can add more teams later.
- **A folder is one project, in one organization.** The database holds the repository's own ID for that, so a new name
  for the repository changes nothing. When the project is there but closed to someone, they get the same answer as for
  another organization's.

## Setting up a project

A project without any run leads to `/projects/setup/<id>`, where someone gets its workflow. Once its pull request is open, or
someone opened GitHub's own editor, the page goes on to `/projects/setup/<id>/first-run`, which asks every few seconds how far the first run is, and opens its
pictures once they are there. Someone who comes back later gets there too. With `file=open` in its address, the first page
stays, so that they can still change the workflow.
[`projectSetups.ts`](../../refracto-cloudflare/src/projectSetups.ts) answers that page.

- **Whoever can create projects in the organization can set one up**, if they can open it. Viewers, guests, and people
  who only come through the repository can't. For them, the card opens the empty list of runs.
- **Everything from the repository is read with the person's own account.** Nobody sees more of it in Refracto than there. The
  permission to read contents is enough for all of it.
- **"Open pull request" adds the workflow in the person's name**, on the branch `refracto-setup-<id>`. The page only sends
  where the pictures are taken. The server writes the file, so nobody can use this to put anything else into a repository.
  The branch's name is all that Refracto needs to find the pull request again, so the database doesn't know about it. A
  second click brings the open one up to date, and no commit on that branch gets lost.
- **The GitHub App needs "Contents", "Pull requests", and "Workflows" for that, each with "Read and write".** An
  organization that let Refracto in before it asked for them has to agree first. Until then, and where the repository's
  rules don't allow the branch, the page offers GitHub's own editor instead.
- **The number of runs is a guess from last month's activity**: pushes, merges, and new branches. GitHub doesn't say which
  branches had a pull request without another permission, so it can be too high. Each page of that list leads to the
  next, so counting takes a while where a lot happens: Storybook's own repository had 2,511 in a month, on 27 pages. After
  50 pages, Refracto gives no number.
- **A deleted project is gone at once, and its files follow.** A bucket deletes 1,000 files at a time, and one Storybook can
  have more than that. So the server deletes them after its answer, for up to 20 seconds. If any are left, it goes on the next
  time anyone opens a list of projects. Before a project's first run, everyone who can set it up can delete it. After that, only
  admins can.
- **A deleted project is never forgotten.** Its workflow can still save runs, until someone removes it from the repository. So
  the server looks for new files of each deleted project once a day.
- **A farm tells everyone what it is**, with a header on the answer that turns strangers away. That is how the page
  finds out whether an address leads to one. The dashboard only passes on yes or no, because anyone can type any address.

## The first pictures of a project

A run where nothing was approved before opens at `/runs/<id>/first-pictures`, with one card for each component and one button
that approves everything. Its cards lead to the usual review. [`firstRun.ts`](../src/engine/firstRun.ts) decides which runs these
are, so a run of named stories never counts.

- **Stories that fail from the start don't stop the rest.** In every other run, a failed story holds back all approvals,
  because it might hide what the change broke. Here there is nothing that it could have broken. So the working pictures are
  approved, and the failures are recorded like [those on main](#failures-that-are-already-on-main), unless someone unchecks that.
  They then stay open in the same run, and the approval is saved as `earlyApprovals`, because a review would close the run.
- **Only a first run can record failures from another branch.** Main has no record yet that could say which of them are new.
- **Accessibility issues that are there from the start can be ignored in the same dialog.** Each gets the reason "There since
  the first pictures". When someone unchecks that, the stories with those issues stay out of the approval. A story that doesn't allow
  any issues stays out in any case.
- **The page says before a review whether someone can send one.** `GET /api/review-access` asks the same rules that the
  review itself meets. When GitHub doesn't answer, the page offers the button, and sending says what is wrong.
- **Someone who turned a picture down goes on in the usual review**, because approving everything would skip what they said.

## The last steps of a new project

After someone approves the first pictures, `/runs/last-steps` says what is left: merging the pull request, requiring the check on the
main branch, and inviting the team. Once the check is required, the page says that the project is ready.
[`lastSteps.ts`](../../refracto-cloudflare/src/lastSteps.ts) reads it all with the person's own GitHub account.

- **Nobody has to say that a step is done.** The pull request is merged once the workflow on the main branch names this
  project's address, and the check counts once GitHub requires it.
- **The name of the check comes from the workflow**, such as `shop / Result`, because someone can rename the job. Until the
  workflow is merged, it is the name that Refracto wrote.
- **A check can be required in two ways:** by a ruleset, or by the older branch protection. The page reads both. Neither needs
  a permission that the GitHub App doesn't have. When one of them doesn't answer, the page says so, instead of calling the check
  optional.
- **"Refracto doesn't block anything yet" stays above the runs until then**, but not after 20 runs. Whoever left the check
  out for that long meant it.
- **Dashboards with one project don't have the page.** Their owner wrote the workflow by hand, and it doesn't say which
  project it belongs to.

## Keeping the review app fast

Lists show screenshots at the size of a stamp, but a page's PNG is often more than 100 KB. So the browser that captures a
new image also saves a small WebP copy, about 10 KB, which takes a tenth of a second. Lists load the copy. Comparing always loads the PNG,
because lossless WebP was no smaller and lossy pictures would show differences that aren't there. While the PNG
loads, the copy stands in for it, and the pictures of the next change load ahead. An image without a copy, such as one
from an older run, shows its PNG everywhere.

## Keeping hosted browsers fast

This is about browsers without machines of their own, such as Playwright Workspaces. A [farm](#capturing-on-a-farm) serves
the Storybook next to each browser.

With images in Cloudflare and browsers in Azure, the slow path would be every browser loading the Storybook from R2. The
design avoids it: **browsers never load anything from the blob store.** The engine serves the build from the machine it
runs on, and Playwright's `exposeNetwork` option tunnels those requests from the hosted browser. This also keeps a private
Storybook off the public internet.

| Traffic | Path | Size, measured on blog-writer |
|---|---|---|
| First story in each worker | Engine machine to browser | 2.6 MB in 9 requests, or 0.6 MB with Brotli |
| Each later story in that worker | Engine machine to browser | 18 KB in 1 request, because the browser cache is kept |
| Screenshots | Browser to engine machine | 24 KB to 147 KB each |
| Changed or new images only | Engine machine to and from R2 | One image each |

What remains is the delay on each Playwright command between the engine and the browser. The engine keeps that low by
doing the per-story work in one script inside the page. By default, Workspaces picks the Azure region closest to the client.

**Measure before settling.** When a runner for Playwright Workspaces is built, compare the tunnel with loading a public sample Storybook from
its published address, at 1, 20, and 50 workers. Record first-story time, later-story time, and snapshots per second. The
published address wins if it captures at least 20% more snapshots per second, or costs at least 20% less per 1,000 snapshots,
without making the other one worse. Only then is private sign-in for capture browsers worth solving. Until that is solved,
private Storybooks use the tunnel. Either result changes a config default, not the engine. The test needs an Azure workspace
and a Cloudflare Worker, so it waits for approval to create them.

## What ships when

| Area | First: the local path | Next: same milestone | Later |
|---|---|---|---|
| Storybook builders | Any, through the project's own script | | |
| Package managers | pnpm, npm, Yarn, Bun | | Deno |
| Browsers | Chromium, Firefox, WebKit, Edge | | |
| Capture runners | Local Playwright | One shared Linux image | The same image on cloud servers, Playwright Workspaces on Azure |
| Blob storage | Local folder | Cloudflare R2 | Azure Blob, other S3-compatible |
| Records | Local files | Runs in Cloudflare R2, baselines on a GitHub branch | |
| Dashboard | On your own computer | Cloudflare Workers, for one project or for several organizations | |
| CI | Exit codes | GitHub Actions, for any repository | Azure DevOps, generic fallback |
| Reports | JSON, JUnit | | SARIF |
| Storybook publishing | | Cloudflare R2, for people who can see the repository | Cloudflare Workers Previews, other hosts |
| Checks | Screenshots, play-function failures, accessibility with axe-core | | |
| Story selection | Every story | Only those that can have changed, with Vite, webpack, and Rspack | |
| Scale-out | One machine, many workers | Many machines sharing one build | |

Cloudflare comes first, and Azure next. The tests use small stand-ins for R2, GitHub, and the sign-in. Those don't prove speed,
or that the real services answer the same way.

## Building the Storybook

Refracto has no adapters for build tools or package managers. The project already has a script that builds its Storybook, with
the right tool and the right settings, so Refracto runs that one. It captures the finished files in the same way, whatever
wrote them.

**Which script.** The one in `buildScript`. Without that setting, Refracto takes the first of these:

1. `build-storybook`
2. A script whose command starts with `build-storybook`
3. A similar name, such as `build:storybook`
4. Any script whose last command builds a Storybook, such as `ENV=production storybook build`. The shortest name wins

A project without any uses `storybook build`, which is right for all frameworks but Angular. Angular needs a script that runs
`ng run <project>:build-storybook`. A script is better than that command, because it keeps its own settings.

**How it runs.** With the project's own package manager, which is the one of the nearest lockfile: pnpm, npm, Yarn, or Bun.
Refracto adds `--output-dir` to the end of the script, so the command that builds the Storybook has to come last in it. If
the folder has no Storybook afterwards, the run stops and says so. Otherwise it could capture an old one.

**In CI.** `refracto ci build` only builds, so that several machines can capture the same files. `--build-dir` skips the build and
takes any finished Storybook.

## Capturing only what can have changed

Most changes affect few stories, and capturing takes most of a run's time. But a story that is left out by mistake hides a
change, and nobody would notice. So Refracto compares what a story loads, and doesn't predict what a change affects.

**What it compares.** The finished Storybook, and not the source. A story is left out when every file that it loads is the
same as in an earlier build. An updated package, a changed compiler setting, or an edit to the Storybook's configuration all
show in the finished files, so none of them needs a rule of its own. Following imports from the changed source files, which
other tools do, misses those, or captures everything after each change to the lockfile.

Storybook can also write a list of the source files behind each story, with `--stats-json`. It leaves out what a story uses
in other ways than by importing it: a Sass partial, a style sheet that another one imports, a Tailwind theme, an image in a
style sheet, or a value from the environment. In [the benchmark](benchmark.md#every-kind-of-storybook), that list missed
changed stories, and the finished files didn't.

**How it reads a build.** Bundlers put a hash of the content in each file's name, and other files refer to that name. So an
edit to one story changes the name of its file, then the content of the file that lists all stories, then that one's name,
and so on. Comparing files directly would find a change in all of them. `engine/finishedFiles/` does this instead:

1. It takes the build apart into pieces, and finds the names in each piece that lead to other pieces.
2. It finds the list of story files, and takes each story's line out of it.
3. It follows the names, starting from the page and from each story's line. That includes what a script would only load
   later.
4. It hashes the contents together with the way the pieces refer to each other, without the hashes in the names of scripts
   and styles. The rest of a name counts, because a story can show it.

**Two formats, and no adapters.** Refracto never asks which tool built the Storybook. It looks at the files, and there are two
ways to keep the code in them:

| | A file for each story file | Many modules in one file |
|---|---|---|
| Written by | Vite, with Rollup or Rolldown | webpack and Rspack, and so Next.js, Angular, and Rsbuild |
| A piece is | A file | A module, which has its path as a name. Which modules share a file depends on the size of all of them, so only the modules count |
| The list of stories | One script has a line for each story file | One module has a line for each story file, with the module and the IDs of the files that it needs |
| A piece that no name leads to | Counts for every story, together with its path | A style sheet: counts for every story. A module that nothing names: counts for every story, together with all that it uses. A module that something names in an unknown way: every story is captured. A module in a file that nothing loads, or a list without files: doesn't count. Any other file: every story is captured if one of them asked for it |

In the second format, the bundler gives each file an ID, and a story's line has the IDs of the files that it needs. The same
files can get other IDs after a small edit, such as a new version of a tool. So in a story's line, Refracto compares what it
does to load each file, and not the ID:

- The modules that the file adds, by name. What is in a module counts by itself.
- The code of a module when another file has a different version of it, because then it depends on the files which one a
  story gets.
- The whole file when it also runs something at once.
- The style sheets that come with the ID. The order of the files counts, too, because style sheets in another order can look
  different.

Every ID counts as it is when Refracto doesn't know all that the script that starts the page does with IDs:

- That script has a loader that isn't one of webpack's or Rspack's own. Each loader gets the ID of every file, so an unknown one
  could do anything with it. The same goes for a loader that is set twice, or in a way that Refracto can't read,
  and for a script with an escape such as `\x65`, which could be a part of an ID.
- Refracto doesn't recognize that script at all, or can't tell which style sheet comes with which ID.

If it knows the script, a single ID still counts whenever it could mean more than its file:

- The script mentions it, or has a pattern that fits it, such as `[5-9]`. A known loader can have a rule for an ID, such as for
  packages that several apps share.
- It has a special letter or an escape, because each file can write it in another way.
- No file has the ID, or more than one has it. webpack sometimes writes files with exactly the same modules, which then have
  all of their IDs in common. It's chance which of them a story gets, so their IDs only count if the files don't all do the same.

Everywhere else, an ID counts like all other text, because an app can have a method that looks as if it loads a file.

A module can also stay in a file that the page does load, although no code uses it anymore. The bundler puts the module of
every `require()` into the build. When the minifier then removes the function around a `require()`, because nobody calls it,
the module stays, and nothing names it anymore. A change to such a module counts for every story, and so does a change to
anything that it uses. All other changes count only for the stories that use what changed.

It's different when something still has the module's name, for example as a part of a longer text. Then it uses the module in a
way that Refracto doesn't know. It could use other modules in that way, too, even some that another story uses in a known way,
and nothing would show that. So Refracto captures every story. A module always has its name wherever something uses it,
because the bundler looks it up by that name while the page runs.

webpack also leaves files behind that nothing loads. It makes one for every `import()` in the source code. When the minifier
later removes the code around an `import()`, because it never runs, the file stays. Refracto ignores the modules in such a
file, but only if nothing mentions its ID: no module that loads files, no line in a list, and neither the page nor its
scripts, which also load files at the start or early. A module that works out an ID while the page runs could still load any
of these files, so what is in them counts for the stories that use such a module. Short names in minified code and texts can
look like that, too. Then a few stories are captured that didn't need it.

The same happens to a `require(name)` for which webpack finds no file. webpack writes a list without any files for it, and the
list stays when the minifier removes the `require`. Storybook's own package for Next.js has such a list. An unused one doesn't
count, because all it can do is fail. As soon as it has a file, webpack writes it in another way, and it counts like any other
module that nothing uses.

The short names that a minifier makes up for variables count as well. They can be different
after an edit to another module in the same file, but only a full JavaScript parser could tell them from other words for
certain. Refracto takes only three things out of the script that starts the page: the tables with the names of all files,
the list of files with styles, and the hash of the whole build.

**Rules come from the bundlers, not from projects.** Each rule rests on what webpack, Rspack, or Vite write for every
project. For the benchmark, the rules were switched off one at a time, and the builds of all projects were compared again. A
rule that leaves something out of the comparison could also hide a change, so it stays only if it saves captures, or if the
check below needs it. A rule that only one project needs doesn't belong here. That project captures more stories instead.

**Adding a format.** A tool that writes its files like Vite or webpack needs nothing new. For any other one, Refracto
captures every story until somebody adds a reader for its format:

1. Write a function of the type `BuildReader`, which is in `buildReader.ts`. It gets the files of a build and returns its
   pieces, with what the page and each story file start from. It returns null for a build in another format, and a reason
   when something isn't certain.
2. Add it to `BUILD_READERS` in `takeApart.ts`. The order doesn't matter, because no two readers can read the same build.
3. Add a sample build to `takeApart.test.ts`. The tests there run for every format: which stories a change reaches, that a
   second build changes nothing, and that no other reader can read it. Tests for what is special about the format go next to
   its reader.

To remove a format, delete its reader, its line in that list, and its sample. Nothing else knows about it. Following the
pieces and comparing stories is the same for all formats.

A reader keeps two things apart. For webpack and Rspack, `modulesInFiles/` has four files that know how the bundlers write
their code: `moduleFiles.ts`, `moduleCode.ts`, `startScript.ts`, and `names.ts`. A new version of a bundler usually needs a
change in one of those. The others decide what counts as a change to a story, and need one only when a build works in
another way.

Readers aren't plugins. One that overlooks something leaves out a story that did change, and nobody would notice. So each one
is a part of Refracto, with the same tests and [the same benchmark](benchmark.md#every-kind-of-storybook) as the others.

**When it isn't certain**, there is no fingerprint, and every story is captured. The run says why in one line. This happens
when a story file isn't in the build, the modules have numbers instead of names, the code is in strings as in a development
build, something that all stories load can show other stories, a script can't be read to its end, or reading fails for any
other reason. If only the list of stories looks different, its text counts for every story. So when a new version of a
bundler writes another format, Refracto captures more stories, and not fewer.

**How it checks itself.** A script can put a file's address together from pieces, and then no name shows that it needs the
file. So a full run compares what each story really asks for with what its fingerprint includes. A story that asks for
another built file is captured each time. So is one that starts a web worker with its own way to load modules, because
nothing says which ones it uses. A page doesn't report the script of a service worker, so with one of those, every story is
captured each time.

**Individual Vite stories.** When the story index identifies each export and the loader points to a single module,
Acorn separates independent story objects from shared code. All imports and shared code remain in each fingerprint.
References between exports, initializers that can execute code and uncertain syntax keep the affected code shared.
If the story module or a dependency leads back to the module, a helper can read any sibling export. Refracto keeps
the whole module in that case and when it detects computed or escaped import paths in those files or the shared preview.
Other build formats retain their existing dependency checks.

**What else counts.** The engine keeps reusable results across runs in `captures.json`, with everything else that decides how
a capture turns out:

| What changed | What happens |
|---|---|
| The code or settings of Refracto, its stabilizers, axe-core, or Playwright | Every story is captured |
| The browser, the test page, or the container's image | Every story is captured |
| Nothing known, but the browser runs on this computer instead of in the container | Every story is captured, because fonts and display settings can change there without a trace |
| A static file that any story asked for, even if it was missing | Every story is captured, because the request doesn't say which story needs it |
| The mode's viewport, color scheme, or globals | The stories in that mode are captured |
| The approved picture changed | Recapture unless the saved picture now matches the approval |
| A file that the story loads from another website | That story is captured. Refracto asks for the file again, the way the browser did, because a website can choose its answer by that. The headers that decide whether a browser may use the file count too. When the browser has the file already, it reports only a few headers, and no website ever got such a request. Nothing says which of the earlier requests brought the file. The story can then only be left out if all of them brought the same file, and still do |
| The story is flaky, failed, or was unstable | It is captured each time |
| The story asked another website for something that can't be compared, such as a request that had no answer, sends data, or carries a cookie or a key. The same goes for anything that a script loads itself, because it can show everything about the answer | It is captured each time |

Each completed run carries validated results into the next cache, including the files they requested and any external
answers to verify again. A stable pending change keeps its original comparison and requires the same baseline and images.
A pending new story remains new. The review always uses current decisions and accessibility allowances.
The cache retains at most three earlier versions per key without external answers. Named runs leave the cache alone.

**Service workers.** Libraries such as Mock Service Worker answer a story's requests in the browser, and pass on the ones that
they don't know. The page only shows that the worker answered. So Refracto leaves out the page's own request, and counts what
the worker asks other websites for:

- A made-up answer comes from the Storybook's own files, so it needs no comparison.
- A file that the worker passes on is compared like any other. What the page wanted it for still decides whether it can be.
- If the worker doesn't read such a file, Chromium doesn't show what is in it, and the story is captured each time. Mock
  Service Worker does read them.

The manifest and the approved images can expire separately. Before reusing an approval, Refracto checks for the
original image and any copy with ignored elements removed. If either is missing, it captures that story and mode again.

**What a run says about it.** A result that was taken over has `unchangedSince` with the commit it comes from. It counts as
unchanged, and its accessibility issues are compared with the ones that are ignored now. A run that left stories out never replaces
`captures.json`, so mistakes can't add up: each comparison goes back to real captures.

**With several machines**, each one takes its share of all the stories first, and then decides which of those to leave out.
So when a website answers one machine and not another, that machine captures more, and no story is lost or captured twice.

The [benchmark](benchmark.md#capturing-only-what-can-have-changed) shows how many stories this leaves out for real pull
requests, and compares each one with a full capture.

## Steps of an interaction test

A run keeps each step of a story's play function: its name, whether it passed, failed, or was skipped, and how long it took.
A failed test also has what was expected and received, the error, its stack, and the line in the story's file. The time to
render the story is kept apart from the test.

**Where the steps come from.** Storybook records every call of a play function for its own Interactions panel, but outside
that panel only when the address has `instrument=true`. Refracto adds that to stories with a test. It listens inside the
page and reads the list once, after the picture is taken. In 192 stories with a test, from three Storybooks, the pictures and
the error messages were the same with and without it, except in two stories whose pictures also vary without it.

Storybook sorts all earlier calls again for every new one, so a test with 400 steps took 15 seconds. Refracto replaces that
part in the page, and the same test takes under a second.

**Names.** A `step("Open the dialog", …)` keeps its name. Any other call is described from what it does, such as
"Click “Submit form”" or "Expect “Success”". Queries that only prepare another step are left out.

**The line.** A built Storybook has no line numbers of the source, and source maps would slow down every build. So Refracto
counts: when the error comes from the second `.toBe("Success")` in the built play function, it is the second one in the
story's source too. If the two don't have the same number of them, there is no line, rather than a wrong one.

**Skipped steps.** Storybook never hears of a step that didn't run. Refracto reads the names of `step` calls from the play
function's code, so only steps with a name are listed as skipped.

**Size.** A run keeps the last 200 steps of a test, counts the ones before them, and always keeps the failed ones. Texts have
limits too, and `engine/` and the check of a pull request's parts share them (`TEST_LIMITS`). In a story that nobody has to
look at, the steps and the accessibility rules that passed are left out. In Refracto's own Storybook, with 312 stories, that
keeps an ordinary run to 4% more than before. A first run, where every story is new, is 89% larger, or 65% when compressed.

**In the review app.** The Tests tab lists the steps of the current mode, because a test can pass in one mode and fail in
another. When steps are inside each other, those around the failed one failed with it, so only the innermost one stands out.
When an error comes from code between two steps, the list says "Error outside a step" at that place. What the test expected
and received is below the picture of that moment. It takes at most half of the picture's space, and a longer error scrolls,
so that it never covers the toolbar.

## Accessibility checks

**Order.** For each story and mode: load it, wait for the play function, take the screenshot, then run axe-core. Axe goes
last for two reasons. It can't affect the image, and the screenshot has already finished any CSS animation, so half-faded
text doesn't show up as a contrast failure. What is hidden or stopped for the screenshot is back before axe runs. The
fixed date, seeded randomness, and reduced motion stay on, and none of them changes the colors, names, or roles that axe checks.

**Time limit.** Reading the page, loading axe, and running it can each take as long as `storyTimeoutMs`. After that, only the
story's check fails, and its picture still counts. The next story gets a new page if this one is stuck in an endless loop.

**Story settings.** Refracto follows Storybook's own `parameters.a11y`, so teams don't configure rules twice:

| Setting | Effect |
|---|---|
| `context`, `config`, `options` | Passed to axe the same way Storybook's accessibility addon does. The `region` rule is off by default, also like the addon |
| `test: "off"` or `disable: true` | The story isn't checked |
| `test: "error"` | Every issue fails, even an ignored one |
| `test: "todo"`, or not set | The merge gate rule below applies |

The addon sets `"todo"` on every story by default, so Refracto can't tell a deliberate `"todo"` from an untouched one.
During capture, Refracto turns off the addon's automatic check so axe doesn't run twice.

**Merge gate, a choice to confirm:**

| Option | What a team sees on its first run |
|---|---|
| **New issues only (recommended)** | Existing issues are listed for review with the new stories. Ignoring them records them, and later runs fail only when a story gains an issue |
| Any issue | CI stays red until every existing issue is fixed or its rule is turned off |

An issue counts as new when a story fails a rule it didn't fail before, or when more elements fail that rule. Counting
elements avoids false alarms when markup moves. The gap is that fixing one element while breaking another under the same
rule goes unnoticed.

**Rules that pass.** For each story, a run also keeps which rules passed and how many elements each one looked at. Axe can
report that itself, but then it describes every element, which took a median of 10 ms more per story. Refracto counts them in
a reporter of its own, which costs nothing that could be measured. The title and WCAG tags of each rule are saved once for the
whole run. The Accessibility tab lists the rules that passed in the current mode. For a run from before this, it leaves the
list and the count out, because they aren't known.

**Where issues appear:**

- **Terminal review:** after the images of a story, each rule with its impact, description, failing elements, and help link.
  One question covers every mode, like in the app. Issues have a question of their own, so approving a new look never hides
  an accessibility problem.
- **JSON:** a list for each story and mode, with every issue marked new or not.
- **JUnit:** a separate test case for each story and mode, so an accessibility failure doesn't hide a visual one. New
  issues fail it, and ignored ones go in its output text.

**Speed.** In quick tests on blog-writer, axe added 170 to 370 ms to each story, or 50% to 70% on top of loading and capturing it.
Two changes cut that without losing coverage:

- **Reuse results for unchanged stories.** Refracto fingerprints what axe reads: the page's elements, form values, styles,
  viewport, screenshot, rule settings, and axe version. It leaves out scripts and links to files, whose names change with every
  edit to the code. If the fingerprint matches an earlier check, it reuses that result.
  Making the fingerprint took a median of 34 ms, against about 320 ms to load and run axe, and it was identical across
  separate browser contexts. A story runs axe as usual if it contains an iframe or a stylesheet the page can't read.
- **Skip an unused step.** Axe downloads every stylesheet again for one experimental rule that is off by default. Skipping that
  made axe about 20% faster and found the same violations. It turns back on if a project enables the rule.

Results are kept in `.refracto/cache/`, outside git. The cache is safe to delete, and CI can save it between runs. Each list
of stabilizers has results of its own, because a stabilizer can change what axe finds without a trace in the fingerprint. Two modes
share a result only when their fingerprints match, so dark mode and mobile are still checked. A project can turn checks off
for one mode or completely.

The [Windows benchmark](benchmark.md) measures three cases: no checks, every story checked, and every result reused. Reused
results matched fresh ones. With 16 and 24 workers, reusing them brought capture speed to within 10% of running no checks.

## Commands and exit codes

| Command | Purpose |
|---|---|
| `refracto` | List every command. A typing mistake then never starts a build |
| `refracto run` | Build, capture, compare, and report |
| `refracto publish` | Build and publish the Storybook, without visual tests. Not built yet |
| `refracto open` | Review runs in the browser. With `--run`, it opens one in the dashboard. `--storybook` opens the Storybook of a run |
| `refracto failures` | List the stories that already fail on main. `failures record` puts them into the baselines |
| `refracto ci build`, `ci parts`, and `ci merge` | Share a run between several machines. Only workflows need them |
| `refracto ci follow` | Internal, so the help and the README leave it out. Save a run for the dashboard while another GitHub workflow captures it. Azure DevOps needs its own way to follow a run |
| `refracto status` | Say how the latest run stands. `--json` prints it for scripts and agents, with the paths of the pictures |
| `refracto status --run` | Get the newest run of a pull request from GitHub, through the GitHub CLI, and say how it stands. It stays out of the list of runs, so nobody approves another branch's pictures by mistake |
| `refracto review` | Step through changes in the terminal and decide on each one |
| `refracto ignore` | Ignore new accessibility issues without prompts, for named stories or `--all`. It needs a `--reason` |
| `refracto approve` and `refracto reject` | Decide on images without prompts, for named stories or `--all`. `reject` also rejects the new accessibility issues of these stories. `approve --all` skips changed stories whose approved image isn't on this machine, new stories that are unstable and, after a browser upgrade, stories that look different |
| `refracto flaky` | Mark stories as flaky, or take the mark off with `--off` |
| `approve`, `reject`, `ignore`, and `flaky` with `--run` | Send the decision to the dashboard, which checks it like one from the review app. They always need names, because `--all` would approve what nobody has seen. They suggest the ID of the run, because the number of a pull request can mean a newer run by then |

| Exit code | Meaning |
|---|---|
| 0 | Nothing to review. Stories that already fail the same way on main don't count, and neither do changes and failures in flaky stories |
| 1 | Unreviewed or rejected changes, new or removed stories, new accessibility issues, or a new failure: a story that didn't render or whose play function failed |
| 2 | Wrong use, or Refracto could not finish |
| 4 | The run of a pull request isn't finished yet |

Every command takes `--json`. It then prints one document on standard output, also for an error, and everything for people
goes to standard error. [The README](../README.md#use-it-from-a-script) lists the fields and the codes. The options are
checked before a command starts, because citty ignores the ones it doesn't know. The definitions in `src/commands`
load the code of a command only when someone uses it, so the help is there at once.

### A package of its own

The command line is in `@better-apps/refracto-cli`, so that a computer without the project, such as a devbox, can install
it without Playwright and the engine. The few parts of Refracto that it needs itself, such as the comparison of two
pictures, are inside its published files.

For everything else it loads `@better-apps/refracto/project` from the project that it runs in. That way, everyone who works
on a project captures with the same version of Refracto, whichever command line they have. If the project has none, it
looks next to itself, which is where a monorepo and an install for the whole computer have it. `PROJECT_API` in
`project.ts` is a number that both have to agree on. When they don't, the command line says which of the two to update.

The project's Refracto never prints. It reports what happens as [events](../src/project/progress.ts), and the command line
decides how they look.

New stories count as needing review, so a story can't merge without an approved baseline.

### Closing the browsers

A run saves its results and prints them before it closes the browsers, because closing can take longer than capturing.
Windows ends a process only once all of its threads have ended, and Chromium runs some of them at a low priority. When other
programs use the whole processor, those threads wait for a turn.

On a PC at 94% to 100% load, closing two browsers took between 0.1 and 11.4 seconds, with a median of 0.6 over 13 runs.
Raising the priority of those threads cut that to 0.1 to 4.2 seconds, with a median of 0.2. Node can't do that without
native code, so Refracto waits, says what it is waiting for after a second, and counts the wait in the total time that it
prints. It doesn't exit early, because that could leave Chromium's temporary files behind.

## The later plugin system

Passing adapter objects in the config already lets someone use their own adapter. A public plugin system would add:

- a published contracts package with a compatibility promise, and a version number that adapters declare;
- loading by package name, for config written in JSON;
- option validation with clear errors, published contract tests, and author docs;
- a trust rule for hosted use. A plugin runs arbitrary code, so it must stay inside that customer's own machine.

### Choices that are expensive to reverse

These deserve the closest look. Once outside users depend on them, changing one breaks their setup or makes them approve
every image again.

| Choice | Why it is hard to undo | Alternative considered |
|---|---|---|
| Environment ID formula | Any change starts a new environment for everyone, and a review like the one after a browser upgrade | Let teams name environments. Simpler, but nothing stops two different machines from sharing a name |
| Baseline files in the user's git repo | Their paths and format become part of every repo | Keep approvals on a server. Needs a server from day one |
| Hashing the PNG file, not its pixels | Every stored image is named this way | Hash decoded pixels. Survives PNG encoder changes, but every image must be decoded |
| Runners return a Playwright `Browser` | Every runner is tied to Playwright and its versions | Runners take a batch of stories and return images. More freedom, but each runner would reimplement capture |
| Story ID and mode name in the key | Renaming a story or mode loses its baseline | Track renames. Can be added later as a move command |

The diff library, worker count, web server, and terminal review can all change without affecting users.

## Libraries

Already approved or in the stack guide: `citty`, `lilconfig`, `axe-core`, `zod`, `@clack/prompts`, `picocolors`, Playwright,
`pixelmatch` and `pngjs` with `@types/pngjs` for comparing images, and `@aws-sdk/client-s3` and `better-auth` in the
Cloudflare package only.

Refracto reads Chromium's own screenshots and writes the pictures of differences itself, in `pngFiles.ts`, because that takes
about a third of the time. `pngjs` reads every other PNG file. `sharp` and `odiff` may be faster still, but each needs a
program built for every system.

The review app uses Fluent UI v9. Its libraries are development dependencies, because the package ships the built app.

These need approval before the adapters that use them are built:

| Library | License | Package | Used for |
|---|---|---|---|
| `@azure/playwright` and `@azure/identity` | MIT | Azure only | Microsoft's connection helper and sign-in |
| `cf` | MIT or Apache-2.0 | Cloudflare only | Cloudflare's local R2 emulator, for the contract tests. Its S3 endpoint is experimental |

**To settle before anyone deploys the dashboard:** Cloudflare's docs describe deploying a Worker through Wrangler. If the `cf` CLI
or a documented API can do it too, Refracto will use that. If not, it needs Wrangler, and that is a separate approval.
