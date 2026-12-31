import { drawCommentPicture, parseCommentPicture } from "@better-apps/refracto/adapters/commentPicture"
import { gitBaselines } from "@better-apps/refracto/adapters/gitBaselines"
import { imagesIn, runsIn, type StoredRuns } from "@better-apps/refracto/adapters/objectStorage"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { Author, PullRequestLink, RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { DecisionRefusedError } from "@better-apps/refracto/decisionRefused"
import { isForkBranch } from "@better-apps/refracto/forkBranch"
import type { BriefPage, BriefStore } from "@better-apps/refracto/review/briefStore"
import { handleReviewRequest } from "@better-apps/refracto/review/handleRequest"
import { briefRun, toApprovedState } from "@better-apps/refracto/review/local/briefRun"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { describePerson } from "@better-apps/refracto/review/local/describePerson"
import { titleOf } from "@better-apps/refracto/review/local/describeRun"
import { describeRunChanges } from "@better-apps/refracto/review/local/describeRunChanges"
import { createPictureFinder, type FindPicture } from "@better-apps/refracto/review/local/pictures"
import type {
  Approver,
  Person,
  ProjectAudience,
  ReviewAccess,
  RunStorybook,
  RunSummary
} from "@better-apps/refracto/review/model"
import { ReviewRefusedError } from "@better-apps/refracto/review/reviewRefused"
import { changeSlices, headOf } from "@better-apps/refracto/slicedRun"
import { attempted } from "./attempted.ts"
import { closedRuns, type OpenRun } from "./closedRuns.ts"
import { commentPictures } from "./commentPictures.ts"
import type { Comments } from "./comments.ts"
import type { SavedState } from "./database/schema.ts"
import type { Fingerprint } from "./fingerprint.ts"
import { hideInRefusal, hidePeople } from "./hiddenPeople.ts"
import { readLastSteps } from "./lastSteps.ts"
import { manualRuns, STARTING, startsRuns } from "./manualRuns.ts"
import type { Notices, Tell } from "./notices.ts"
import { refuseTask, type Task } from "./ownAccount.ts"
import { refuseWith, type Permission, type ProjectAccess } from "./projectAccess.ts"
import { changesChecks, CHANGING_CHECKS, projectChecks } from "./projectChecks.ts"
import type { DoLater } from "./projectLists.ts"
import type { ProjectPeople } from "./projectPeople.ts"
import { correctState, fingerprint, watchRuns, type StateStore } from "./projectStates.ts"
import { openRepositoryFiles } from "./repositoryFiles.ts"
import { parsePlace, toPlace, type Reviewers } from "./reviewers.ts"
import type { RunRows } from "./runRows.ts"
import type { Reviewer } from "./signIn.ts"
import { parseStorybookPath, type ProjectStorybooks } from "./storybookSite.ts"
import { timed } from "./timings.ts"

/** Enough for a few weeks, and few enough for the memory and the time that a Worker has. */
export const MOST_RUNS = 30

/** The dashboard's addresses that lead to Storybooks. */
export const STORYBOOKS = "/storybooks/"

/** What people say about a run. */
const COMMENTS = /^\/api\/runs\/[^/]+\/conversations(?:\/|$)/

/** A search with draft decisions sends them in the request body. It never saves them. */
function readsProject(request: Request) {
  return (
    request.method === "GET" ||
    (request.method === "POST" && /^\/api\/runs\/[^/]+\/stories$/.test(new URL(request.url).pathname))
  )
}

/** The newest runs. With a search, it's another list. */
const RUNS = "/api/runs"

/** Who reviews a run. */
const REVIEWERS = /^\/api\/runs\/[^/]+\/reviewers(?:\/|$)/

/** Each flaky mark starts another run, while people still answer the one before it. Nobody makes many in a row. */
const MOST_UNANSWERED = 5

/** On a computer that stays on, work after the answer goes on by itself. */
const goOn: DoLater = () => undefined

/**
 * Cloudflare stops the work of a request when someone leaves the page or has their answer. Other requests can wait for the same
 * rows, and would then wait forever. It never rejects.
 */
async function untilEnd<Result>(work: Promise<Result>): Promise<void> {
  await attempted(work)
}

const NO_RUN = "There is no run at this address."

export interface ProjectOptions {
  id: string
  /** The project's name in its Refracto config, or in its `package.json`. */
  name: string
  /** The files of this project only, from `projectObjects`. */
  objects: ObjectStore
  access: ProjectAccess
  storybooks: ProjectStorybooks
  /** Where the repository is. */
  host: RepositoryHost
  /** Its name there, such as `ada/shop`. */
  repository: string
  /** The project's folder in the repository. */
  folder: string
  /** Who can open it. Left out where everyone comes through the repository. */
  audience?: () => Promise<ProjectAudience>
  /** Finds out which of these addresses belong to people whom the organization removed. */
  findRemoved?: (emails: readonly string[]) => Promise<ReadonlySet<string>>
  /** Stands for the address of someone that not everyone may learn. */
  hideAddress: Fingerprint
  /** Where lists find what they show of each run. Without this, they read all of its results. */
  rows?: RunRows
  /** Where a list of several projects finds how this one is doing. */
  states?: StateStore
  /** Without this, people can’t comment. */
  comments?: Comments
  /** Without this, a run has one reviewer. It needs `findPeople`, too. */
  reviewers?: Reviewers
  /** Finds people for a mention or a review. Without this, nobody can be found. */
  findPeople?: (reviewer: Reviewer, me: Person) => ProjectPeople
  /** Without this, nobody hears about a mention, an answer, or a review that someone asks for. It needs `findPeople`, too. */
  notices?: Pick<Notices, "tell">
}

/** Answers for one project. The addresses that it gets are without the project's own part. */
export interface ProjectPages {
  /** The data of the review app, and the way into the Storybooks. */
  answer(request: Request, reviewer: Reviewer, doLater?: DoLater): Promise<Response>
  /** Needs no sign-in. Returns null when there is no such picture. */
  drawCommentPicture(url: URL): Promise<string | null>
  /** Reads the runs, and saves how the project is doing. */
  updateState(this: void): Promise<void>
  /** Ends the wait of the runs at these places when nobody has to answer them anymore. It leaves out what it can't end. */
  settleRuns(this: void, places: readonly string[], reviewer: Reviewer): Promise<void>
}

/** What it remembers is about this project alone. */
export function openProject(options: ProjectOptions): ProjectPages {
  const {
    id,
    name: project,
    objects,
    access,
    storybooks,
    host,
    repository,
    folder,
    audience,
    rows,
    states,
    comments,
    reviewers,
    findPeople,
    findRemoved,
    notices,
    hideAddress
  } = options

  // Cloudflare keeps a Worker running between requests, so these save reading the same files again.
  const blobs = rememberStarts(imagesIn(objects))
  const address = `/projects/${id}`
  const pictures = commentPictures(objects, address)
  const savedRuns = runsIn(objects)

  const runs = watchRuns(savedRuns, async (runId) => {
    // The run can be older than those of the list, and an approval in it still belongs to the history of its components.
    const renewed = await attempted(renewRow(runId))

    if (renewed instanceof Error) {
      console.error("The history of a component can miss what just changed.", renewed)
    }

    await updateState()
  })

  const closed = closedRuns({ runs: savedRuns, host, repository, onChange: updateState })

  const briefs = rows?.open({
    projectId: id,
    files: savedRuns,
    async brief(run) {
      // Each run knows the sizes of its own pictures, and those of many runs would fill the memory.
      const { find, learnSizes } = createPictureFinder(blobs, address)

      // A picture that was missing when the run was saved can be there now, so this looks for it again.
      const measured = changeSlices(run, (slice) => {
        learnSizes({ pictureSizes: slice.pictureSizes })

        return slice
      })

      const missing = new Set<string>()

      const findPicture: FindPicture = async (hash, background) => {
        const picture = await find(hash, background)

        if (!picture) {
          missing.add(hash)
        }

        return picture
      }

      return {
        brief: await briefRun(measured, findPicture),
        changes: describeRunChanges(toApprovedState(measured), findPicture),
        missingPictures: missing
      }
    },
    hasPicture: async (hash) => (await createPictureFinder(blobs).find(hash, "")) !== null
  })

  const everything: View = {
    runs,
    briefs,
    describeAuthor: async (author) => describePerson(author),
    findAddress: () => null
  }

  /** Where all Storybooks share one address, code in one can read the others. So a fork's Storybook doesn't open there. */
  const canOpenStorybook = (branch: string) => storybooks.isolatesRuns || !isForkBranch(branch)

  async function findStorybook(run: Pick<RunRecord, "id" | "branch">): Promise<RunStorybook> {
    const isReady = canOpenStorybook(run.branch) && (await storybooks.has(run.id))

    return isReady ? { state: "ready", url: `${address}${STORYBOOKS}${run.id}` } : { state: "missing" }
  }

  /** A saved run still names people who are gone since. */
  async function keepApprovers(
    approvers: readonly Approver[],
    findAddress: View["findAddress"]
  ): Promise<readonly Approver[]> {
    const addressOf = ({ person }: Approver) => person.email ?? findAddress(person.id) ?? ""
    const removed = await findRemoved?.(approvers.flatMap((approver) => addressOf(approver) || []))

    return approvers.filter((approver) => !removed?.has(addressOf(approver)))
  }

  /** A change always starts from the runs as they are saved. So its answer has nobody in it, except in a refusal. */
  async function chooseView(
    request: Request,
    reviewer: Reviewer,
    first: Promise<BriefPage> | undefined
  ): Promise<View> {
    const found = briefs && first ? startWith(briefs, first) : briefs

    if (!readsProject(request) || (await access.canSeeAddresses(reviewer))) {
      return { ...everything, briefs: found }
    }

    const { hide, hideIn, hideInBriefs, findAddress } = hidePeople({
      projectId: id,
      email: reviewer.email,
      fingerprint: hideAddress
    })

    return {
      runs: hideIn(runs),
      briefs: found && hideInBriefs(found),
      describeAuthor: async (author) => describePerson(await hide(author)),
      findAddress
    }
  }

  function tellAs(by: Reviewer, doLater: DoLater): Tell {
    const found = findPeople?.(by, describePerson(by))

    return (describe) => {
      if (notices && found) {
        doLater(notices.tell({ projectId: id, by, findRecipients: found.findRecipients, describe }))
      }
    }
  }

  function openComments(reviewer: Reviewer, doLater: DoLater) {
    return comments?.open({
      projectId: id,
      reviewer,
      me: describePerson(reviewer),
      pictures,
      tell: tellAs(reviewer, doLater),
      async checkReviewer() {
        const permission = await access.canResolve(reviewer)

        if (!permission.isGranted) {
          throw new ReviewRefusedError(permission.reason ?? "viewer", permission.message)
        }
      }
    })
  }

  function openReviewers(reviewer: Reviewer, doLater: DoLater) {
    const found = findPeople?.(reviewer, describePerson(reviewer))

    return (
      found &&
      reviewers?.open({
        projectId: id,
        reviewer,
        findReviewer: found.findReviewer,
        tell: tellAs(reviewer, doLater),
        async checkApprover() {
          const permission = await access.canReview(reviewer)

          if (!permission.isGranted) {
            throw permission.reason
              ? new ReviewRefusedError(permission.reason, permission.message)
              : new DecisionRefusedError(permission.message)
          }
        }
      })
    )
  }

  function openSource(reviewer: Reviewer, view: View, doLater: DoLater = goOn) {
    const { name, email } = reviewer
    const files = openRepositoryFiles(reviewer, host, repository)
    const baselines = gitBaselines(files, { folder: `${folder}/.refracto/baselines` })
    const asked = openReviewers(reviewer, doLater)

    return createLocalSource({
      project,
      address,
      projectDir: folder,
      configFile: null,
      blobs,
      records: {
        ...baselines,
        ...view.runs,
        started: {
          ...view.runs.started,
          listIds: (limit, after) => timed("started", () => view.runs.started.listIds(limit, after)),
          load: (runId) => timed("started", () => view.runs.started.load(runId))
        }
      },
      briefs: view.briefs,
      mostRuns: MOST_RUNS,
      // An approval goes to the branch that the run is from.
      readCheckout: async ({ branch, commit }) => ({ branch, commit }),
      me: { name, email },
      findStorybook,
      keepApprovers: (approvers) => keepApprovers(approvers, view.findAddress),
      comments: openComments(reviewer, doLater),
      reviewers: asked && { ...asked, list: (found) => timed("reviewers", () => asked.list(found)) },
      correctRuns: (found) => closed.correct(reviewer, found.flatMap(toOpenRun))
    })
  }

  async function readState(): Promise<SavedState> {
    const nobody = { id: "", name: "", email: "", accounts: new Map() }
    // The versions first. When a run changes in between, the state counts as old, and someone works it out again.
    const versions = await runs.listVersions(MOST_RUNS)
    const known = await states?.find()
    const [organization] = await openSource(nobody, everything).listProjects("")
    const { newestRun, pictures, storyCount, waiting } = organization!.projects[0]!

    // A project that had runs once is set up, also when they are gone.
    const isSettingUp = versions.length === 0 && known?.isSettingUp !== false

    return { newestRun, pictures, storyCount, waiting, isSettingUp, runs: await fingerprint(versions) }
  }

  async function renewRow(runId: string) {
    await briefs?.renew(runId)
  }

  async function updateState() {
    if (states) {
      await correctState(states, readState)
    }
  }

  async function openStorybook(runId: string, page: string): Promise<Response> {
    const saved = await runs.openRun(runId)
    const run = saved ? headOf(saved) : await runs.started.load(runId)

    if (!run) {
      return new Response(NO_RUN, { status: 404 })
    }

    return canOpenStorybook(run.branch)
      ? Response.redirect(await storybooks.letIn(runId, page), 302)
      : new Response("This run comes from a fork, so you can’t open its Storybook here.", { status: 403 })
  }

  function checkAccess(request: Request, reviewer: Reviewer): Promise<Permission> {
    if (readsProject(request)) {
      return access.canOpen(reviewer)
    }

    const { pathname } = new URL(request.url)

    if (REVIEWERS.test(pathname)) {
      return canChooseReviewers(reviewer)
    }

    // An approval is a commit, and a comment isn’t.
    return COMMENTS.test(pathname) ? access.canComment(reviewer) : access.canReview(reviewer)
  }

  async function canChooseReviewers(reviewer: Reviewer): Promise<Permission> {
    const permission = await access.canResolve(reviewer)

    return !permission.isGranted && permission.reason === "viewer"
      ? { ...permission, message: "You can look at this project, but only a reviewer can choose who reviews a run." }
      : permission
  }

  /** Someone can merge the pull request while a page with its run is open. */
  async function checkRun(reviewer: Reviewer, id: string) {
    const saved = await runs.openRun(id)

    if (saved) {
      const run = headOf(saved)

      await closed.correct(reviewer, [
        {
          ...run,
          isClosed: run.isClosed === true,
          pullRequest: run.pullRequest?.number ?? null,
          title: titleOf(run)
        }
      ])
    }
  }

  async function answerData(request: Request, reviewer: Reviewer, doLater: DoLater): Promise<Response> {
    const { pathname, search } = new URL(request.url)
    const isList = request.method === "GET" && pathname === RUNS && search === ""
    // Finding out what someone may do can take as long as finding the runs, so both start now. Without access, nobody gets
    // them.
    const first = isList ? briefs?.find(MOST_RUNS) : undefined

    if (first) {
      doLater(untilEnd(first))
    }

    const permission = await timed("access", () => checkAccess(request, reviewer))

    if (!permission.isGranted) {
      const task = findTask(request)

      return refuseWith(task ? refuseTask(permission, task, { host, repository }) : permission)
    }

    const picture = await pictures.open(request)

    if (picture) {
      return picture
    }

    const view = await chooseView(request, reviewer, first)
    const source = openSource(reviewer, view, doLater)

    /** Reads a run again when its pull request turns out to be closed. */
    const loadOpen = async <Run extends Parameters<typeof toOpenRun>[0]>(load: () => Promise<Run | null>) => {
      const run = await load()

      return run && (await closed.correct(reviewer, toOpenRun(run))) ? load() : run
    }

    const loadSavedRun = async (id: string) => {
      const saved = await source.loadSavedRun(id)

      const candidates = saved?.run
        ? toOpenRun({
            ...saved.run,
            title: titleOf(saved.run),
            pullRequest: saved.run.pullRequest ?? null,
            commit: { id: saved.run.commit },
            outcome: saved.outcome
          })
        : []

      return (await closed.correct(reviewer, candidates)) ? source.loadSavedRun(id) : saved
    }

    const answer = await handleReviewRequest(
      {
        ...source,
        ...findPeople?.(reviewer, describePerson(reviewer)),
        ...manualRuns({ project, repository, host, access, runs, describeAuthor: view.describeAuthor }, reviewer),
        ...projectChecks({ id, project, repository, folder, host, access }, reviewer),
        loadRun: (id) => loadOpen(() => source.loadRun(id)),
        loadRunOverview: (id) => loadOpen(() => source.loadRunOverview(id)),
        loadSavedRun,
        async submitReview(id, submission) {
          await checkRun(reviewer, id)
          await source.submitReview(id, submission)
        },
        async withdrawReview(id) {
          await checkRun(reviewer, id)
          await source.withdrawReview(id)
        },
        async setReviewers(id, choice) {
          await checkRun(reviewer, id)
          await source.setReviewers(id, choice)
        },
        async removeReviewers(id, personIds) {
          await checkRun(reviewer, id)
          await source.removeReviewers(id, personIds)
        },
        async setFlaky(id, storyIds, isFlaky) {
          await checkRun(reviewer, id)
          await source.setFlaky(id, storyIds, isFlaky)
        },
        loadReviewAccess: () => readReviewAccess(reviewer),
        // Without an organization, someone set the project up by hand, and its workflow says nothing about this
        // address.
        loadLastSteps: async () =>
          audience && view.briefs
            ? readLastSteps({ address, repository, folder, host, access, audience, briefs: view.briefs }, reviewer)
            : null
      },
      request
    )

    doLater(catchUp(isList))

    return answer.ok || (await access.canSeeAddresses(reviewer)) ? answer : hideInRefusal(answer)
  }

  /** Does what nobody has to wait for. It never rejects. */
  async function catchUp(isList: boolean) {
    if (isList) {
      await checkState()
    }

    // After the state, because many runs don't fit into a Worker's memory.
    const renewed = await attempted(Promise.resolve(briefs?.catchUp()))

    if (renewed instanceof Error) {
      console.error("A list can show what was saved about a run before.", renewed)
    }
  }

  /** Asks before someone approves, so that nobody finds out only afterwards. */
  async function readReviewAccess(reviewer: Reviewer): Promise<ReviewAccess> {
    const permission = await access.canReview(reviewer)
    const { reason = null, message = "", status } = permission.isGranted ? { status: 200 } : permission

    return {
      repository: { name: repository, url: `https://${host.address}/${repository}` },
      folder: folder || null,
      refusal: reason && { reason, message },
      isUnknown: status === 503
    }
  }

  /** The state can be old when the database didn't answer once, or when a run was saved past this server. */
  async function checkState() {
    if (!states) {
      return
    }

    const [versions, state] = await Promise.all([
      attempted(runs.listVersions(MOST_RUNS).then(fingerprint)),
      attempted(states.find())
    ])

    if (state instanceof Error || state?.runs !== versions) {
      await updateState()
    }
  }

  /**
   * Finds the newest run of a pull request or a branch that someone has answered, however many other runs there are. It comes
   * without its results.
   */
  async function findAnswered(place: string): Promise<RunRecord | null> {
    const where = parsePlace(place)

    if ("runId" in where) {
      const run = await runs.openRun(where.runId)

      return run && headOf(run)
    }

    let before: string | undefined

    for (let looked = 0; looked < MOST_UNANSWERED; looked += 1) {
      const [found] = await runs.openRuns(1, { ...where, before })
      const run = found ? headOf(found) : null

      if (!run || run.answers || run.review) {
        return run
      }

      before = run.id
    }

    return null
  }

  async function settleRuns(places: readonly string[], reviewer: Reviewer) {
    const { isGranted } = await access.canReview(reviewer)

    if (!isGranted) {
      return
    }

    const source = openSource(reviewer, everything)

    async function settleRun(place: string) {
      const run = await findAnswered(place)

      if (run?.answers && !run.review && !run.isClosed && toPlace(run) === place) {
        await checkRun(reviewer, run.id)
        // Changing nobody is enough: the run then looks again at whom it waits for.
        await source.setReviewers(run.id, { personIds: [], isOptional: false })
      }
    }

    // One after another, because many runs don't fit into a Worker's memory.
    for (const place of places) {
      const settled = await attempted(settleRun(place))

      if (settled instanceof Error) {
        console.error("A run still waits, although nobody has to answer it.", settled)
      }
    }
  }

  return {
    settleRuns,
    async answer(request, reviewer, doLater = goOn) {
      const { pathname, search } = new URL(request.url)

      if (!pathname.startsWith(STORYBOOKS)) {
        const answer = answerData(request, reviewer, doLater)
        doLater(untilEnd(answer))

        return answer
      }

      const storybook = parseStorybookPath(pathname.slice(STORYBOOKS.length - 1))
      const permission = await access.canOpen(reviewer)

      if (!permission.isGranted) {
        return new Response(permission.message, { status: permission.status })
      }

      return storybook
        ? openStorybook(storybook.runId, `${storybook.file}${search}`)
        : new Response(NO_RUN, { status: 404 })
    },
    /** Opening a picture takes its hash, which is only in the repository, its pull requests, and its runs. */
    async drawCommentPicture(url) {
      const picture = parseCommentPicture(url)
      const png = picture && (await blobs.read(picture.hash))

      return png ? drawCommentPicture(png, picture.areas) : null
    },
    updateState
  }
}

/** What someone may learn about the people in the runs. */
interface View {
  runs: StoredRuns
  briefs: BriefStore | undefined
  describeAuthor(this: void, author: Author): Promise<Person>
  /** Finds the address of someone in an answer that doesn't have it. */
  findAddress(this: void, id: string): string | null
}

/** The first list that the source asks for is on its way already. */
function startWith(briefs: BriefStore, first: Promise<BriefPage>): BriefStore {
  const started = [first]

  return { ...briefs, find: async (limit, filter) => started.pop() ?? briefs.find(limit, filter) }
}

interface SummarizedRun extends Pick<RunSummary, "branch" | "id" | "outcome" | "startedAt" | "title"> {
  pullRequest: Pick<PullRequestLink, "number"> | null
  commit: Pick<RunSummary["commit"], "id">
}

/** Only a run that nobody answered can close, or open again. */
function toOpenRun({ id, title, branch, pullRequest, commit, startedAt, outcome }: SummarizedRun): OpenRun[] {
  return outcome === "review" || outcome === "closed"
    ? [
        {
          id,
          title,
          branch,
          pullRequest: pullRequest?.number ?? null,
          commit: commit.id,
          startedAt,
          isClosed: outcome === "closed"
        }
      ]
    : []
}

/** What someone wants to do, when it isn't a review. */
function findTask(request: Request): Task | null {
  if (startsRuns(request)) {
    return STARTING
  }

  return changesChecks(request) ? CHANGING_CHECKS : null
}

/** Remembers the first bytes of each image. The app needs its size on every page, and an image never changes. */
function rememberStarts(blobs: BlobStore): BlobStore {
  const starts = new Map<string, Uint8Array>()

  return {
    ...blobs,
    async read(hash, length) {
      const known = length === undefined ? undefined : starts.get(hash)
      const bytes = known ?? (await blobs.read(hash, length))

      if (bytes && length !== undefined) {
        starts.set(hash, bytes.slice(0, length))
      }

      return bytes
    }
  }
}
