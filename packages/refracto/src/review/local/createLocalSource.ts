import path from "node:path"
import { filterAsync, memoize, omit, orderBy, pick, uniq } from "es-toolkit"
import { DEFAULT_CHECKS, type Checks } from "../../checks.ts"
import type { BlobStore } from "../../contracts/blobStore.ts"
import type { RecordStore } from "../../contracts/recordStore.ts"
import type { LineRange } from "../../contracts/runLines.ts"
import type { Author, RunRecord } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import type { StartedRun } from "../../contracts/startedRun.ts"
import { DecisionRefusedError } from "../../decisionRefused.ts"
import {
  saveAnswer,
  saveSettled,
  saveSharedFlakyMark,
  settle,
  takeAnswerBack,
  type Asked,
  type Panel
} from "../../engine/answers.ts"
import { readBlob } from "../../engine/blobs.ts"
import {
  holdsBackApprovals,
  isLeftOpen,
  saveDecisions,
  saveFlakyMark,
  saveReview,
  takeReviewBack,
  type Checkout,
  type Decided
} from "../../engine/decisions.ts"
import { ChangedRunError, expectVersion } from "../../engine/expectVersion.ts"
import { allPass } from "../../engine/gate.ts"
import { MAIN_BRANCHES } from "../../engine/mainBranch.ts"
import { rehearse } from "../../engine/rehearse.ts"
import { createRunId } from "../../engine/runParts.ts"
import {
  changeSlices,
  everySlice,
  gather,
  gatherAll,
  headOf,
  naming,
  readNamed,
  readSlices,
  someSlice
} from "../../slicedRun.ts"
import type { BriefStore, RunBrief } from "../briefStore.ts"
import { ClosedRunError } from "../closedRunError.ts"
import type { CommentStore, DiscussedRun } from "../commentStore.ts"
import type {
  Approver,
  ComponentSummary,
  Conversation,
  ListPart,
  Person,
  ReviewSubmission,
  RunOutcome,
  RunOverview,
  RunStorybook,
  RunSummary
} from "../model.ts"
import { notImplemented } from "../notImplemented.ts"
import { findProjects } from "../projects.ts"
import { ReplacedRunError } from "../replacedRunError.ts"
import type { AskedReviewer, ReviewedRun, ReviewerStore } from "../reviewerStore.ts"
import type { StreamedRecord, StreamedRun, StreamedSavedRun, StreamedSource } from "../streamedSource.ts"
import { ListedByKey, relist, type Listed } from "../streamJson.ts"
import { pickView, toApprovedState } from "./briefRun.ts"
import { briefsOf } from "./briefsOf.ts"
import { countByWeek, describeProblems, pickFeatured } from "./describeAccessibility.ts"
import { findChange } from "./describeChanges.ts"
import { describeComponent, listComponents } from "./describeComponents.ts"
import { backgroundOf } from "./describeMode.ts"
import { choosePictures, describeOwnProject } from "./describeOwnProject.ts"
import { describePerson } from "./describePerson.ts"
import { describeProjectModes, gatherExample, gatherModes } from "./describeProjectModes.ts"
import type { Reviewing } from "./describeReviewers.ts"
import { describeReviewNote } from "./describeReviewNote.ts"
import { describeOverview, describeRun, findRunOutcome, summarizeView, titleOf } from "./describeRun.ts"
import {
  describeStartedOverview,
  describeStartedRun,
  isCapturing,
  isRecent,
  LONGEST_RUN_MS
} from "./describeStartedRun.ts"
import { describeStories } from "./describeStories.ts"
import { findReplacedRuns, isUnanswered, listWaitingRuns } from "./findReplacedRuns.ts"
import { findRuns, matches } from "./findRuns.ts"
import { gatherCounts } from "./gatherCounts.ts"
import { findMainRun, listBriefs } from "./listBriefs.ts"
import { listPastApprovers } from "./listPastApprovers.ts"
import { listStories } from "./listStories.ts"
import { createPictureFinder } from "./pictures.ts"
import { showOwnDecisions } from "./showOwnDecisions.ts"
import { countRun } from "./storyStates.ts"
import { isFirst, toDecisions } from "./toDecisions.ts"

/** Enough history for the eight weeks that the accessibility page shows, in a project that runs a few times a day. */
const MANY_RUNS = 200

/** Someone else can decide at the same moment, but not again and again. */
const SUBMIT_ATTEMPTS = 3
const HASH = /^[\da-f]{64}$/

/** Someone who has to ask picks one of them, so more wouldn't help. */
const MOST_APPROVERS = 3

/** Usually the first one of them has already replaced the run. */
const NEWER_AT_ONCE = 10

/** How many approved changes the page of a component shows. */
const MOST_VERSIONS = 20

/** More than a team captures at the same time. */
const MOST_STARTED_RUNS = 20

/** Most of the runs that have started lately are finished, so this asks for the names of more than it reads. */
const MOST_STARTED_NAMES = 200

export interface LocalSourceOptions {
  project: string
  /** What the project's addresses start with, such as `/projects/shop`. Leave it out when the server has only one project. */
  address?: string
  projectDir: string
  /** Relative to the folder, or null when the project has none. */
  configFile: string | null
  blobs: BlobStore
  records: RecordStore
  /** How many of the newest runs to list. An older one still opens from a link to it. */
  mostRuns?: number
  /** Reads what git has checked out now, because that can change while the app is open. */
  readCheckout: (run: RunRecord) => Promise<Checkout>
  /** Reads what the project's runs let pass. Without this, it's what applies to every new project. */
  readChecks?: () => Promise<Checks>
  /** The person who uses this computer, from git. */
  me: Author | null
  /** Looks each time, because a Storybook can come or go while the app is open. */
  findStorybook: (run: Pick<RunRecord, "id" | "branch">) => Promise<RunStorybook>
  /** Leaves out people who can't approve anymore. Without this, everyone who once approved something still counts. */
  keepApprovers?: (approvers: readonly Approver[]) => Promise<readonly Approver[]>
  /**
   * Saves which of these runs ended with their pull request, before a list says how they stand. Returns whether that
   * changed any. Without this, the runs stay as they are saved.
   */
  correctRuns?: (runs: readonly RunSummary[]) => Promise<boolean>
  /** Without this, the only comments are the notes of reviews. */
  comments?: CommentStore
  /** Without this, a run has one reviewer. */
  reviewers?: ReviewerStore
  /** Finds runs for lists. Without this, each list reads the whole runs. */
  briefs?: BriefStore | undefined
}

interface ReviewerChange {
  /** Whom the run waits for afterwards. */
  next: readonly Asked[]
  save: () => Promise<void>
}

/** Shows and reviews saved runs. */
export function createLocalSource(options: LocalSourceOptions): StreamedSource {
  const { project, address, projectDir, blobs, records, mostRuns = MANY_RUNS, readCheckout, findStorybook } = options
  const { comments, correctRuns = async () => false, reviewers } = options
  const me: Person = options.me ? describePerson(options.me) : { id: "me", name: "You", email: null }
  const { find: findPicture, learnSizes, show: showPicture } = createPictureFinder(blobs, address)

  /** Whoever reads a slice also gets the sizes of its pictures. */
  const learnFrom = (run: SlicedRun): SlicedRun =>
    changeSlices(run, (slice) => {
      learnSizes(slice)

      return slice
    })

  const briefs =
    options.briefs ??
    briefsOf({
      findPicture,
      list: async (limit, filter) => (await records.openRuns(limit, filter)).map(learnFrom)
    })

  const listNewest = () => listBriefs(briefs, mostRuns)

  /** The rest of the dashboard knows the person who is looking by another ID. */
  const toAccount = (id: string) => (id === me.id && reviewers ? reviewers.myId : id)

  /** The ID comes from a web address and can become part of a file path. */
  const isRunId = (id: string) => /^[\w-]+$/.test(id)

  const findRun = async (id: string) => {
    const run = isRunId(id) ? await records.openRun(id) : null

    return run && learnFrom(run)
  }

  const findRunToChange = async (id: string) => {
    const run = await findRun(id)

    if (!run) {
      throw new Error("This run isn’t on this computer any more.")
    }

    return run
  }

  /** Who can review each run, by its ID. It asks once for all of them. */
  async function readReviewing(runs: readonly ReviewedRun[]): Promise<ReadonlyMap<string, Reviewing>> {
    if (!reviewers || runs.length === 0) {
      return new Map()
    }

    const { myId, list } = reviewers
    const asked = await list(runs)

    return new Map(runs.map(({ id }) => [id, { myId, asked: asked.get(id) ?? [] }]))
  }

  /** The run as this person has to review it. */
  const showMine = async (run: SlicedRun) => (reviewers ? showOwnDecisions(run, reviewers.myId) : run)

  /** What this person decided themself. Null where a run only has one answer, which is then everyone's. */
  function findMine(run: SlicedRun): StreamedSavedRun["mine"] {
    const { answers = [], review } = headOf(run)
    // They reviewed it before several people could.
    const isOlder = answers.length === 0 && review !== null && review.reviewer?.email === options.me?.email

    if (!reviewers || isOlder) {
      return null
    }

    const { myId } = reviewers

    return new ListedByKey(
      relistSlices(run, (slice) =>
        Object.entries(slice.answers?.find(({ personId }) => personId === myId)?.decisions ?? {})
      )
    )
  }

  async function describeStorybook(
    run: Pick<RunRecord, "id" | "branch">,
    startedRun?: StartedRun
  ): Promise<RunStorybook> {
    const storybook = await findStorybook(run)

    if (storybook.state !== "missing") {
      return storybook
    }

    const started = startedRun ?? (await records.started?.load(run.id))

    return started?.isUploadingStorybook && isRecent(started) ? { state: "uploading" } : storybook
  }

  async function loadStarted<Details>(
    id: string,
    describe: (run: StartedRun) => Details
  ): Promise<(Details & { storybook: RunStorybook }) | null> {
    const run = isRunId(id) ? await records.started?.load(id) : null

    return run ? { ...describe(run), storybook: await describeStorybook(run, run) } : null
  }

  const summarizeAll = (runs: readonly RunBrief[], reviewing?: ReadonlyMap<string, Reviewing>): RunSummary[] =>
    runs.map((run) => summarizeView(run, pickView(run, reviewers?.myId), me, reviewing?.get(run.id)))

  /** Names the runs that can still take pictures. The names say when each one started, so this doesn't read any. */
  const nameStarted = async () =>
    (await records.started?.listIds(MOST_STARTED_NAMES, createRunId(new Date(Date.now() - LONGEST_RUN_MS)))) ?? []

  async function readStarted(ids: readonly string[]): Promise<StartedRun[]> {
    const runs = await Promise.all(ids.slice(0, MOST_STARTED_RUNS).map(async (id) => records.started?.load(id)))

    return runs.flatMap((run) => run ?? [])
  }

  /** Reads the ones that a list of the newest runs has to add. A full list doesn't go back to before its last run. */
  function readUnlisted(ids: readonly string[], runs: readonly RunBrief[]): Promise<StartedRun[]> {
    const listed = new Set(runs.map(({ id }) => id))
    const start = runs.length < mostRuns ? "" : (runs.at(-1)?.id ?? "")

    return readStarted(ids.filter((id) => id > start && !listed.has(id)))
  }

  /** Without `reviewing`, the runs are right except for who reviews them. */
  function describeList(
    runs: readonly RunBrief[],
    started: readonly StartedRun[],
    reviewing?: ReadonlyMap<string, Reviewing>
  ): readonly RunSummary[] {
    const finished = new Set(runs.map(({ id }) => id))
    const capturing = started.filter((run) => !finished.has(run.id) && isCapturing(run))
    const summaries: RunSummary[] = [...capturing.map(describeStartedRun), ...summarizeAll(runs, reviewing)]

    const commits = new Map(runs.map((run) => [run.id, run.decisionCommits]))

    const replaced = findReplacedRuns(
      summaries.map((run) => ({ ...run, commit: run.commit.id, decisionCommits: commits.get(run.id) }))
    )

    return summaries.map((run) => (replaced.has(run.id) ? { ...run, outcome: "replaced" as const } : run))
  }

  async function describeRuns(runs: readonly RunBrief[]) {
    const [started, reviewing] = await Promise.all([
      nameStarted().then((ids) => readUnlisted(ids, runs)),
      readReviewing(runs)
    ])

    return describeList(runs, started, reviewing)
  }

  /** Each of these can take a while, so whatever doesn't need the others goes on at the same time. */
  async function listRuns() {
    const [runs, ids] = await Promise.all([listNewest(), nameStarted()])
    const starting = readUnlisted(ids, runs)

    const [reviewing, started, isOutdated] = await Promise.all([
      readReviewing(runs),
      starting,
      starting.then((unlisted) => correctRuns(describeList(runs, unlisted)))
    ])

    return isOutdated ? describeRuns(await listNewest()) : describeList(runs, started, reviewing)
  }

  /** Reads the run that shows the project as it is now. An approval that waits for someone else doesn't count yet. */
  async function loadMainRun(runs: readonly RunBrief[]): Promise<SlicedRun | null> {
    const main = await findMainRun(briefs, runs)
    const run = main ? await findRun(main.id) : null

    return run && toApprovedState(run)
  }

  const listWaitingIds = (runs: readonly RunBrief[]) => listWaitingRuns(runs).map(({ id }) => id)

  /** Lists what the project has now. Without `runs`, nobody needs to know what they say about each component. */
  async function listAllComponents(
    main: SlicedRun | null,
    runs: readonly RunBrief[] | null
  ): Promise<Listed<ComponentSummary>> {
    if (!main) {
      return []
    }

    const waiting = runs ? await briefs.listWaiting(listWaitingIds(runs)) : []

    const news = {
      inReview: new Set(waiting.map(({ componentId }) => componentId)),
      findChangeDates: runs ? briefs.findChangeDates : async () => new Map<string, string>()
    }

    return relist(() => listComponents(main, news, findPicture))
  }

  /** How many issues were open at the end of each week. It looks further back than the list of runs. */
  const countOpenByWeek = () =>
    countByWeek(new Date(), (ends) =>
      briefs.countOpenIssues(
        MAIN_BRANCHES,
        ends.map((end) => createRunId(new Date(end.getTime() + 1)))
      )
    )

  /** What a list of projects shows. It reads only one run with its results. */
  async function describeProject(runs: readonly RunSummary[], main: SlicedRun | null) {
    const pictures = choosePictures()

    for await (const component of await listAllComponents(main, null)) {
      pictures.add(component)
    }

    const counts = main && (await gather(main, gatherCounts()))

    return describeOwnProject({
      name: project,
      storyCount: counts?.storyCount ?? 0,
      runs,
      pictures: pictures.finish()
    })
  }

  /** The newest run of the same branch, when it replaced this one. A run of named stories is only about those, so it stays. */
  async function findReplacement(run: Omit<RunRecord, "results">, outcome: RunOutcome): Promise<string | null> {
    if (!isUnanswered({ outcome }) || run.onlyStories) {
      return null
    }

    let before: string | undefined

    for (;;) {
      const { briefs: newer, next } = await briefs.find(NEWER_AT_ONCE, { branch: run.branch, after: run.id, before })

      const others = newer.map(({ id, branch, commit, startedAt }) => ({
        id,
        branch,
        commit,
        startedAt,
        outcome: "unchanged" as const
      }))

      const found = findReplacedRuns([{ ...run, outcome }, ...others]).get(run.id)

      // The newest ones can all come from decisions about this run, and those don't replace it.
      if (found !== undefined || next === null) {
        return found ?? null
      }

      before = next
    }
  }

  async function loadRun(id: string): Promise<StreamedRun | null> {
    const run = await findRun(id)

    if (!run) {
      return loadStarted(id, describeStartedRun)
    }

    return describeAround(run, (shown, reviewing) => describeRun(shown, me, findPicture, reviewing))
  }

  async function loadRunOverview(id: string): Promise<RunOverview | null> {
    const run = await findRun(id)

    if (!run) {
      return loadStarted(id, describeStartedOverview)
    }

    return describeAround(run, (shown, reviewing) =>
      describeOverview(shown, me, { reviewing, isOwnView: shown !== run })
    )
  }

  /** Adds what the run itself doesn't say: whether a newer one replaced it, and where its Storybook is. */
  async function describeAround<Details extends { outcome: RunOutcome }>(
    run: SlicedRun,
    describe: (shown: SlicedRun, reviewing: Reviewing | undefined) => Promise<Details>
  ): Promise<Details & { replacedBy: string | null; storybook: RunStorybook }> {
    const head = headOf(run)
    const reviewing = (await readReviewing([head])).get(head.id)
    const [details, storybook] = await Promise.all([describe(await showMine(run), reviewing), describeStorybook(head)])
    const replacedBy = await findReplacement(head, details.outcome)

    return { ...details, ...(replacedBy && { outcome: "replaced" as const }), replacedBy, storybook }
  }

  /** Reads something out of a run the way this person sees it. */
  async function readShown<Found>(id: string, read: (shown: SlicedRun) => Promise<Found>): Promise<Found | null> {
    const run = await findRun(id)

    return run && read(await showMine(run))
  }

  /** A page can be older than the newest run, or than the end of the pull request, so it can still offer decisions. */
  async function refuseOutdated(run: RunRecord, outcome: RunOutcome) {
    const id = await findReplacement(run, outcome)
    const newest = id && (await findRun(id))

    if (newest) {
      throw new ReplacedRunError(titleOf(headOf(newest)))
    }

    if (run.isClosed) {
      throw new ClosedRunError()
    }
  }

  /** The notes of a run's reviews, the oldest first. */
  async function listNotes(run: SlicedRun): Promise<readonly Conversation[]> {
    const { answers = [], earlyApprovals = [], review } = headOf(run)

    const early = earlyApprovals.flatMap((approval, index) =>
      describeReviewNote(approval, { id: `approval-${index + 1}`, me, verdict: "approved" })
    )

    const answered = answers.flatMap((answer) =>
      describeReviewNote(answer, { id: `review-${answer.personId}`, me, verdict: answer.verdict })
    )

    // The review of a run with answers is one of them.
    if (!review || answers.some(({ submittedAt }) => submittedAt === review.submittedAt)) {
      return [...early, ...answered]
    }

    const outcome = await findRunOutcome(await showMine(run))
    const verdict = outcome === "rejected" ? "rejected" : "approved"

    return [...early, ...describeReviewNote(review, { id: "review", me, verdict }), ...answered]
  }

  async function readPanel(run: RunRecord): Promise<Panel | null> {
    const reviewing = (await readReviewing([run])).get(run.id)

    return reviewing ? { personId: reviewing.myId, asked: reviewing.asked } : null
  }

  const listComments = async (run: SlicedRun) => (await comments?.list(await discuss(run))) ?? []

  /**
   * Saves a change that isn't an approval. It can still be all that a run waited for, and is then refused while a comment
   * blocks the run.
   */
  async function changeUnlessBlocked(run: SlicedRun, change: (store: RecordStore) => Promise<SlicedRun>) {
    const isBlocked = (await listComments(run)).some(isBlockingNow)

    if (
      isBlocked &&
      !(await everySlice(run, allPass)) &&
      (await everySlice(await rehearse(records, run, change), allPass))
    ) {
      throw new DecisionRefusedError(BLOCKED)
    }

    await change(records)
  }

  /** Changes who reviews a run. When it waited only for someone who doesn't have to answer anymore, its approvals count now. */
  async function changeReviewers(
    runId: string,
    change: (run: SlicedRun, asked: readonly AskedReviewer[], store: ReviewerStore) => Promise<ReviewerChange>
  ) {
    if (!reviewers) {
      return notImplemented("reviewers")
    }

    const run = await findRunToChange(runId)
    const head = headOf(run)
    const outcome = await findRunOutcome(await showMine(run))
    await refuseOutdated(head, outcome)

    if (outcome !== "review") {
      throw new DecisionRefusedError("Nobody has to review this run anymore, so its reviewers stay as they are.")
    }

    const asked = (await reviewers.list([head])).get(head.id) ?? []
    const { next, save } = await change(run, asked, reviewers)
    const settled = await settle(run, next)

    if (settled === "approved") {
      await reviewers.checkApprover()
    }

    // This can be refused, and the run then still waits for the same people.
    if (settled !== "waiting") {
      const checkout = await readCheckout(head)
      await changeUnlessBlocked(run, (store) => saveSettled(store, head, checkout, next))
    }

    await save()
  }

  async function submitReview(runId: string, submission: ReviewSubmission, attemptsLeft = SUBMIT_ATTEMPTS) {
    const run = await findRunToChange(runId)
    const head = headOf(run)
    const outcome = await findRunOutcome(await showMine(run))
    // Someone else can have answered since the page opened, and a second answer would be just as outdated.
    await refuseOutdated(head, outcome === "unchanged" ? outcome : "review")
    const allowed = refuseHeldUp(submission, await listComments(run))

    const review = {
      reviewer: options.me,
      submittedAt: new Date().toISOString(),
      note: submission.note || (await keptNote(run, { me: options.me, myId: reviewers?.myId }))
    }

    const decisions = await toDecisions(run, allowed, {
      // Looks for each approved picture itself, because one that a run has the size of can be gone by now.
      findPicture: createPictureFinder(blobs, address).find,
      myId: reviewers?.myId
    })

    const [checkout, panel] = await Promise.all([readCheckout(head), readPanel(head)])
    const isWaited = panel?.asked.some(({ isOptional, personId }) => !isOptional && personId !== panel.personId)

    // Next to an answer that counts, what this person approves has to wait like everything else.
    const hasAnswers = head.answers?.some(({ isOpinion, personId }) => !isOpinion || personId === panel?.personId)

    // What is ready is only known for the run as it was read just now.
    const store = submission.approvesReady
      ? expectVersion(records, (await run.saved.lines.readSums()).version)
      : records

    try {
      if (!isWaited && !hasAnswers && (await leavesOpen(run, submission, decisions))) {
        await saveDecisions(store, head, decisions, checkout, review)
      } else if (panel) {
        await saveAnswer(store, head, decisions, review, checkout, panel)
      } else {
        await saveReview(store, head, decisions, review, checkout)
      }
    } catch (error) {
      if (!(error instanceof ChangedRunError) || attemptsLeft <= 1) {
        throw error
      }

      await submitReview(runId, submission, attemptsLeft - 1)
    }
  }

  async function discuss(run: SlicedRun): Promise<DiscussedRun> {
    // Many comments can be about the same story.
    const find = memoize((changeId: string) => findChange(run, changeId, findPicture))

    return {
      record: headOf(run),
      notes: await listNotes(run),
      async findShot({ changeId, shotId }) {
        return (await find(changeId))?.shots.find(({ id }) => id === shotId) ?? null
      },
      async nameStory({ changeId }) {
        const change = await find(changeId)

        return change ? `${change.title} ${change.subtitle}` : null
      }
    }
  }

  async function openComments(runId: string) {
    if (!comments) {
      return notImplemented("comments")
    }

    return { comments, run: await discuss(await findRunToChange(runId)) }
  }

  return {
    async listProjects(text) {
      const newest = await listNewest()
      const [runs, main] = await Promise.all([describeRuns(newest), loadMainRun(newest)])
      const projects = findProjects([await describeProject(runs, main)], text)

      return [{ id: "local", name: null, canCreate: true, teams: [], projects }]
    },
    // There are no teams on someone's own computer.
    loadTeamProjects: async () => null,
    loadNewOrganizationOptions: async () => notImplemented("newOrganizations"),
    createOrganization: async () => notImplemented("newOrganizations"),
    joinOrganization: async () => notImplemented("joiningOrganizations"),
    loadOrganization: async () => notImplemented("organizationSettings"),
    updateOrganization: async () => notImplemented("organizationSettings"),
    addDomain: async () => notImplemented("organizationSettings"),
    checkDomain: async () => notImplemented("organizationSettings"),
    removeDomain: async () => notImplemented("organizationSettings"),
    listOrganizationProjects: async () => notImplemented("organizationTeams"),
    listOrganizationTeams: async () => notImplemented("organizationTeams"),
    loadOrganizationTeam: async () => notImplemented("organizationTeams"),
    createTeam: async () => notImplemented("organizationTeams"),
    renameTeam: async () => notImplemented("organizationTeams"),
    deleteTeam: async () => notImplemented("organizationTeams"),
    addTeamPeople: async () => notImplemented("organizationTeams"),
    removeTeamPerson: async () => notImplemented("organizationTeams"),
    addTeamProjects: async () => notImplemented("organizationTeams"),
    setTeamApproval: async () => notImplemented("organizationTeams"),
    removeTeamProject: async () => notImplemented("organizationTeams"),
    listOrganizationPeople: async () => notImplemented("organizationPeople"),
    invitePeople: async () => notImplemented("invitations"),
    sendInvitationAgain: async () => notImplemented("invitations"),
    changeOrganizationPerson: async () => notImplemented("organizationPeople"),
    removeOrganizationPerson: async () => notImplemented("organizationPeople"),
    acceptInvitation: async () => notImplemented("joiningOrganizations"),
    loadNewProjectOptions: async () => notImplemented("newProjects"),
    listRepositories: async () => notImplemented("newProjects"),
    findStorybooks: async () => notImplemented("newProjects"),
    listFolders: async () => notImplemented("newProjects"),
    createProject: async () => notImplemented("newProjects"),
    loadProjectSetup: async () => notImplemented("newProjects"),
    loadFirstRun: async () => notImplemented("newProjects"),
    openSetupPullRequest: async () => notImplemented("newProjects"),
    loadProjectUsage: async () => notImplemented("newProjects"),
    deleteProject: async () => notImplemented("newProjects"),
    checkCaptureService: async () => notImplemented("newProjects"),
    // There is no main branch on a server to protect, and nobody to invite.
    loadLastSteps: async () => null,
    // Whoever has the files can approve.
    loadReviewAccess: async () => ({ repository: null, folder: null, refusal: null }),
    // A server with several projects sends the question to the right one before it gets here.
    loadAccessTo: async () => null,
    // The config and the folder on this computer say all of it.
    loadProjectDetails: async () => notImplemented("projectDetails"),
    updateProject: async () => notImplemented("projectDetails"),
    async loadProject() {
      const run = await loadMainRun(await listNewest())
      const head = run && headOf(run)

      const example = gatherExample()
      const counts = gatherCounts()
      const modes = head ? gatherModes(head) : null

      if (run && modes) {
        await gatherAll(run, [counts, example, modes])
      }

      return {
        name: project,
        me,
        ...counts.finish(),
        modes: head && modes ? await describeProjectModes(head, modes.finish(), example.finish(), findPicture) : [],
        folder: path.resolve(projectDir),
        configFile: options.configFile,
        mainRunId: head?.id ?? null,
        storybook: head ? await describeStorybook(head) : { state: "missing" }
      }
    },
    async loadSearchable() {
      const newest = await listNewest()
      const main = await loadMainRun(newest)

      const [runs, components, waiting] = await Promise.all([
        describeRuns(newest),
        listAllComponents(main, newest),
        briefs.listWaitingStories(listWaitingIds(newest))
      ])

      return {
        projects: [{ project: await describeProject(runs, main), teams: [], organization: null }],
        teams: [],
        runs,
        components,
        ...describeStories(main, waiting, findPicture)
      }
    },
    listRuns,
    loadRun,
    loadRunOverview,
    listRunStories: (id, search) => readShown(id, (run) => listStories(run, search, showPicture)),
    async loadRunStory(id, storyId) {
      return readShown(id, (run) => findChange(run, storyId, findPicture))
    },
    listFirstComponents: (id, part) =>
      readShown(id, async (run) => {
        const components = await run.saved.lines.readFirstComponents(toRange(part))

        return Promise.all(
          components.map(async ({ group, name, picture, stories, storyId }) => ({
            name,
            kind: group,
            storyCount: stories,
            storyId,
            picture: picture && (await showPicture(picture, backgroundOf(headOf(run), picture.mode)))
          }))
        )
      }),
    listNotCaptured: (id, part) =>
      readShown(id, async (run) => {
        const components = await run.saved.lines.readNotCaptured(toRange(part))

        return components.map(({ id: componentId, name, stories }) => ({ id: componentId, name, storyCount: stories }))
      }),
    async findRuns(search) {
      const newest = new Map<string, Promise<RunBrief | undefined>>()

      const findNewest = async (branch: string) => (await listBriefs(briefs, 1, { branch }))[0]

      /** A search can go back further than the list of runs, so the branch says which run is its newest. */
      async function correctOutcome(summary: RunSummary): Promise<RunSummary> {
        if (!isUnanswered(summary)) {
          return summary
        }

        const finding = newest.get(summary.branch) ?? findNewest(summary.branch)
        newest.set(summary.branch, finding)
        const other = await finding
        const isReplaced = other !== undefined && other.id !== summary.id && other.startedAt > summary.startedAt

        return isReplaced ? { ...summary, outcome: "replaced" } : summary
      }

      const read = new Set<string>()

      const found = await findRuns(search, {
        find: briefs.find,
        async describe(runs) {
          runs.forEach(({ id }) => read.add(id))

          return Promise.all(summarizeAll(runs, await readReviewing(runs)).map(correctOutcome))
        },
        correct: correctRuns
      })

      const isWanted = search.before === undefined && (search.states?.includes("capturing") ?? true)
      const names = isWanted ? await nameStarted() : []
      const started = await readStarted(names.filter((id) => !read.has(id)))

      const capturing = await filterAsync(
        started.filter((run) => isCapturing(run) && matches(run, search)),
        async ({ id }) => (await records.openRun(id)) === null
      )

      return { ...found, runs: [...capturing.map(describeStartedRun), ...found.runs] }
    },
    async loadSavedRun(id) {
      const [details, run] = await Promise.all([loadRun(id), findRun(id)])

      return (
        details && {
          // Who said what is in the list of reviewers. The rest is only for taking an answer back.
          run: run && streamRecord(await showMine(run)),
          mine: run && findMine(run),
          outcome: details.outcome,
          replacedBy: details.replacedBy,
          reviewers: details.reviewers
        }
      )
    },
    async listComponents() {
      const newest = await listNewest()

      return listAllComponents(await loadMainRun(newest), newest)
    },
    async loadComponent(id) {
      const newest = await listNewest()

      const [main, waiting, changeDates, approved] = await Promise.all([
        loadMainRun(newest),
        briefs.listWaiting(listWaitingIds(newest)),
        briefs.findChangeDates([id]),
        briefs.listApproved(id, MOST_VERSIONS)
      ])

      const open = waiting.find(({ componentId }) => componentId === id)

      return (
        main &&
        describeComponent(
          main,
          id,
          {
            openChange: open ? pick(open, ["runId", "changeId"]) : null,
            changedAt: changeDates.get(id) ?? null,
            approved
          },
          findPicture
        )
      )
    },
    async loadAccessibility() {
      const newest = await listNewest()
      const main = await loadMainRun(newest)

      if (!main) {
        return { problems: [], featuredIssueIds: [], openByWeek: [], stopped: null }
      }

      const [problems, openByWeek] = await Promise.all([describeProblems(main, findPicture), countOpenByWeek()])
      const holding = listWaitingRuns(newest).find(({ stopped }) => stopped)

      return {
        problems,
        featuredIssueIds: pickFeatured(problems),
        openByWeek,
        stopped: holding?.stopped ? { ...holding.stopped, runId: holding.id, runTitle: titleOf(holding) } : null
      }
    },
    listTeam: async () => notImplemented("team"),
    async listApprovers() {
      const approvals = (await listNewest()).flatMap((run) => run.approvals)
      const approvers = listPastApprovers(approvals, me)
      const current = (await options.keepApprovers?.(approvers)) ?? approvers

      return current.slice(0, MOST_APPROVERS)
    },
    async listConversations(runId) {
      const run = await findRun(runId)

      if (!run) {
        return []
      }

      return comments
        ? orderBy(await comments.list(await discuss(run)), [({ messages }) => messages[0]?.createdAt], ["desc"])
        : listNotes(run)
    },
    async startConversation(runId, conversation) {
      const { comments: store, run } = await openComments(runId)

      // Nothing sends emails yet.
      return { conversationId: await store.start(run, conversation), isEmailed: false }
    },
    async updateConversation(runId, conversationId, change) {
      const { comments: store, run } = await openComments(runId)
      await store.update(run, conversationId, change)
    },
    async addMessage(runId, conversationId, message) {
      const { comments: store, run } = await openComments(runId)
      await store.addMessage(run, conversationId, message)
    },
    async updateMessage(runId, conversationId, messageId, change) {
      const { comments: store, run } = await openComments(runId)
      await store.updateMessage(run, conversationId, messageId, change)
    },
    findPeople: async () => notImplemented("people"),
    loadPerson: async () => notImplemented("people"),
    loadGroup: async () => notImplemented("people"),
    listNotices: async () => notImplemented("notifications"),
    countUnreadNotices: async () => notImplemented("notifications"),
    markNoticesRead: async () => notImplemented("notifications"),
    async readPicture(id) {
      // The ID comes from a web address and becomes part of a file path.
      return HASH.test(id) ? readBlob(blobs, id) : null
    },
    async readPreview(id) {
      return HASH.test(id) ? ((await blobs.previews?.read(id)) ?? null) : null
    },
    submitReview,
    async withdrawReview(runId) {
      const run = await findRunToChange(runId)
      const head = headOf(run)
      // Without its review, the run would wait again. So the same runs replace it as before the review.
      await refuseOutdated(head, "review")
      const [checkout, panel] = await Promise.all([readCheckout(head), readPanel(head)])

      // Before several people could review a run, it only had one review.
      await changeUnlessBlocked(run, (store) =>
        panel && head.answers
          ? takeAnswerBack(store, head, checkout, panel)
          : takeReviewBack(store, head, options.me, checkout)
      )
    },
    findBranches: async () => notImplemented("startRun"),
    startRun: async () => notImplemented("startRun"),
    openStartPullRequest: async () => notImplemented("startRun"),
    runAgain: async () => notImplemented("runAgain"),
    async setReviewers(runId, choice) {
      const { isOptional } = choice
      const personIds = uniq(choice.personIds.map(toAccount))

      await changeReviewers(runId, async (run, asked, store) => {
        // The first one who can't review decides what the message says.
        for (const personId of personIds) {
          await store.check(personId)
        }

        const others = asked.filter(({ personId }) => !personIds.includes(personId))

        return {
          next: [...others, ...personIds.map((personId) => ({ personId, isOptional }))],
          async save() {
            const { storyCount } = countRun(run, (await run.saved.lines.readSums()).stories)
            await store.save({ ...headOf(run), storyCount }, { personIds, isOptional })
          }
        }
      })
    },
    async removeReviewers(runId, ids) {
      const personIds = uniq(ids.map(toAccount))

      await changeReviewers(runId, async (run, asked, store) => {
        const head = headOf(run)

        for (const personId of personIds) {
          const person = asked.find((candidate) => candidate.personId === personId)
          const answer = head.answers?.find((candidate) => candidate.personId === personId)

          if (answer && answer.verdict !== null) {
            const name = person?.name ?? "This person"
            throw new DecisionRefusedError(`${name} has reviewed this run already, so they stay in its list.`)
          }

          if (!person) {
            throw new DecisionRefusedError("Nobody asked this person to review this run.")
          }
        }

        return {
          next: asked.filter(({ personId }) => !personIds.includes(personId)),
          save: () => store.remove(head, personIds)
        }
      })
    },
    remindReviewer: async () => notImplemented("reviewers"),
    async setFlaky(runId, storyIds, isFlaky) {
      const run = await findRunToChange(runId)
      const head = headOf(run)
      const outcome = await findRunOutcome(await showMine(run))
      await refuseOutdated(head, outcome)
      const unknown = await findUnknownStory(run, storyIds)

      if (unknown !== null) {
        throw new DecisionRefusedError(`This run has no story called ${unknown}.`)
      }

      const [checkout, panel] = await Promise.all([readCheckout(head), readPanel(head)])

      await changeUnlessBlocked(run, (store) =>
        panel
          ? saveSharedFlakyMark(store, head, { storyIds, isFlaky }, checkout, panel.asked)
          : saveFlakyMark(store, head, { storyIds, isFlaky }, checkout)
      )
    },
    invite: async () => notImplemented("invitations"),
    async loadChecks() {
      const settings = await options.readChecks?.()

      return { settings: settings ?? DEFAULT_CHECKS, repository: null, proposal: null, refusal: null }
    },
    openChecksPullRequest: async () => notImplemented("projectSettings"),
    loadEmailSettings: async () => notImplemented("emails"),
    saveEmailSettings: async () => notImplemented("emails"),
    loadReviewSettings: async () => notImplemented("reviewRules"),
    updateReviewSettings: async () => notImplemented("reviewRules"),
    addReviewRule: async () => notImplemented("reviewRules"),
    updateReviewRule: async () => notImplemented("reviewRules"),
    removeReviewRule: async () => notImplemented("reviewRules")
  }
}

const toRange = ({ count, from }: ListPart): LineRange => ({ from, to: from + count })

const BLOCKED = "A comment blocks this approval. Resolve it first."

const isBlockingNow = ({ isBlocking, resolved }: Conversation) => isBlocking && !resolved

/**
 * Refuses an approval while a comment blocks it. Whoever rejects something doesn't have to wait for answers, but can't
 * approve the picture of such a comment along with it. Approving everything that is ready leaves that one open.
 */
function refuseHeldUp(submission: ReviewSubmission, conversations: readonly Conversation[]): ReviewSubmission {
  const { approvesReady, verdicts } = submission
  const isRejecting = Object.values(verdicts).some((byMode) => Object.values(byMode).includes("rejected"))
  const blocking = conversations.filter(isBlockingNow)

  const isHeldUp = blocking.some(
    ({ place }) => !isRejecting || (place !== null && verdicts[place.changeId]?.[place.shotId] === "approved")
  )

  if (isHeldUp) {
    throw new DecisionRefusedError(BLOCKED)
  }

  if (!approvesReady) {
    return submission
  }

  const leavesOpen = { ...approvesReady.leavesOpen }

  for (const { place } of blocking) {
    if (place) {
      leavesOpen[place.changeId] = [...(leavesOpen[place.changeId] ?? []), place.shotId]
    }
  }

  return { ...submission, approvesReady: { ...approvesReady, leavesOpen } }
}

/**
 * Whether the first pictures of a project are approved while something in the run still needs work. That isn't the answer to
 * the run yet, and it doesn't hold back the pictures.
 */
async function leavesOpen(run: SlicedRun, { verdicts }: ReviewSubmission, decisions: Decided): Promise<boolean> {
  const hasRejected = Object.values(verdicts).some((byMode) => Object.values(byMode).includes("rejected"))

  return !hasRejected && (await isFirst(run)) && isLeftOpen(run, decisions)
}

/** One person can answer in several steps. What they said about a rejected story then stays, until they say something else. */
async function keptNote(
  run: SlicedRun,
  { me, myId }: { me: Author | null; myId: string | undefined }
): Promise<string> {
  const { answers, review } = headOf(run)
  const mine = answers?.find(({ personId }) => personId === myId)

  if (mine) {
    return mine.verdict === "approved" ? "" : mine.note
  }

  const isOwn = me !== null && review?.reviewer?.email === me.email

  return isOwn && review && (await someSlice(run, holdsBackApprovals)) ? review.note : ""
}

/** Finds the first of these stories that the run doesn't have. */
async function findUnknownStory(run: SlicedRun, storyIds: readonly string[]): Promise<string | null> {
  const unknown = new Set(storyIds)

  for await (const [{ results }] of readNamed(naming(run, storyIds))) {
    results.forEach(({ storyId }) => unknown.delete(storyId))
  }

  const [first] = unknown

  return first ?? null
}

/** Reads something out of every slice, each time that someone asks for it. */
const relistSlices = <Item>(run: SlicedRun, find: (slice: RunRecord) => Iterable<Item>) =>
  relist(async function* () {
    for await (const [slice] of readSlices(run)) {
      yield* find(slice)
    }
  })

function streamRecord(run: SlicedRun): StreamedRecord {
  const { pictureSizes, missingPictures, ...head } = omit(headOf(run), ["answers", "beforeReview"])

  return {
    ...head,
    results: relistSlices(run, ({ results }) => results),
    ...(pictureSizes && {
      pictureSizes: new ListedByKey(relistSlices(run, (slice) => Object.entries(slice.pictureSizes ?? {})))
    }),
    ...(missingPictures && { missingPictures: relistSlices(run, (slice) => slice.missingPictures ?? []) })
  }
}
