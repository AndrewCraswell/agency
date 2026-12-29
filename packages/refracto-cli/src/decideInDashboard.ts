import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { holdsBackApprovals } from "@better-apps/refracto/engine/decisions"
import {
  hasFailedAccessibility,
  hasNewFailure,
  isSetAside,
  needsReview,
  type ReviewPart
} from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import type { ReviewSubmission, Verdict } from "@better-apps/refracto/review/model"
import { uniq } from "es-toolkit"
import {
  checkNames,
  findByName,
  findStories,
  listIssues,
  readReason,
  readRules,
  type DecisionFlags,
  type IgnoreFlags
} from "./decide.ts"
import { describeMark, findUnmarked, type FlakyFlags } from "./flaky.ts"
import { checkRules, countNewIssues, listNewIssues } from "./issues.ts"
import { describeDashboardRun, repeatRun, type OtherRunFlags } from "./otherRun.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { readProjectOfRun } from "./project/findRun.ts"
import { loadDashboardRun, type DashboardRunRecord } from "./project/loadDashboardRun.ts"
import { openDashboard, type DashboardProject, type ProjectQuestion } from "./project/openDashboard.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { describeWaiting } from "./reviewers/describeReviewers.ts"
import { drawDecision, type DecisionView } from "./screens/drawDecision.ts"
import { systemKeys, type KeyStore } from "./signIn/keyStore.ts"
import { findStanding, suggestStory } from "./status.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { cleanText, describeOrigin } from "./viewRun.ts"
import { whileAsking } from "./whileAsking.ts"

export interface RejectFlags extends DecisionFlags {
  /** What the author has to change. */
  note?: string | undefined
}

interface OpenRun {
  dashboard: DashboardProject
  run: RunRecord
  mine: DashboardRunRecord["mine"]
  /** The options that name exactly this run in the next command, with a space in front. */
  options: string
  json: boolean
}

type Made = Pick<DecisionView, "stories" | "title"> & {
  /** What a script gets, next to how the run stands. */
  report: Readonly<Record<string, boolean | string | readonly (string | object)[]>>
}

/** Approves pictures of a run in the dashboard. */
export async function approveThere(
  names: readonly string[],
  flags: DecisionFlags & OtherRunFlags,
  keys: KeyStore = systemKeys
): Promise<void> {
  const open = await openRun(names, flags, keys)
  const selected = findNamed(open, names)
  checkApproval(selected, open)
  const chosen = selected.filter((result) => needsReview(result, "image"))
  const flaky = selected.filter(isSetAside)

  // What someone else approved doesn't count as this person's answer.
  if (chosen.some((result) => findOwn(open, result, "image") !== "accepted")) {
    await sendReview(open, { verdicts: giveVerdict(chosen, "approved") })
  }

  await report(open, {
    title: chosen.length === 0 ? "Nothing to approve" : `Approved ${plural(chosen.length, "picture")}`,
    stories: listModes(chosen),
    report: {
      approved: chosen.map(({ key }) => key),
      skipped: flaky.map(({ key }) => ({ story: key, reason: "flaky" }))
    }
  })
}

/** Rejects stories of a run in the dashboard: their pictures, and their new accessibility issues. */
export async function rejectThere(
  names: readonly string[],
  flags: OtherRunFlags & RejectFlags,
  keys: KeyStore = systemKeys
): Promise<void> {
  const open = await openRun(names, flags, keys)
  const selected = findNamed(open, names)
  const chosen = selected.filter((result) => needsReview(result, "image") || needsReview(result, "violations"))
  const note = flags.note?.trim() ?? ""

  if (note !== "" || chosen.some((result) => isRejectionOpen(open, result))) {
    await sendReview(open, { verdicts: giveVerdict(chosen, "rejected"), note })
  }

  const withIssues = chosen.filter((result) => needsReview(result, "violations"))

  await report(open, {
    title: chosen.length === 0 ? "Nothing to reject" : `Rejected ${plural(chosen.length, "picture")}`,
    stories: listModes(chosen),
    report: { rejected: chosen.map(({ key }) => key), issues: listIssues(withIssues) }
  })
}

/** Takes everything back that this person said about a run in the dashboard, so that it waits for a review again. */
export async function takeBackThere(
  flags: OtherRunFlags & Pick<DecisionFlags, "json">,
  keys: KeyStore = systemKeys
): Promise<void> {
  const open = await openRun(null, flags, keys)
  await send(open, "review", { method: "DELETE", body: {} })
  const after = await load(open)
  const parts: readonly ReviewPart[] = ["image", "violations"]

  // The run can now also look different where only someone else has decided.
  const changed = open.run.results.filter((result) => {
    const next = after?.run.results.find(({ key }) => key === result.key)

    return after && next && parts.some((part) => findOwn(open, result, part) !== findOwn(after, next, part))
  })

  await report(
    open,
    {
      title: "Took your review back",
      stories: listModes(changed),
      report: { takenBack: changed.map(({ key }) => key) }
    },
    after
  )
}

/** What this person decided, which can be something else than what the run shows. */
const findOwn = ({ mine }: Pick<OpenRun, "mine">, { key, decisions }: StoryResult, part: ReviewPart) =>
  mine ? (mine[key]?.[part] ?? null) : decisions[part]

/** Whether a rejection changes something. Someone can take back only a part of it, so each part counts. */
function isRejectionOpen(open: OpenRun, result: StoryResult): boolean {
  const parts: readonly ReviewPart[] = ["image", "violations"]

  return parts.some((part) => needsReview(result, part) && findOwn(open, result, part) !== "rejected")
}

/** Ignores new accessibility issues of a run in the dashboard. */
export async function ignoreThere(
  names: readonly string[],
  flags: IgnoreFlags & OtherRunFlags,
  keys: KeyStore = systemKeys
): Promise<void> {
  const reason = readReason(flags)
  const open = await openRun(names, flags, keys)
  const storyIds = findStories(open.run.results, names, { run: "This run", options: open.options })

  const withIssues = open.run.results.filter(
    (result) => storyIds.includes(result.storyId) && needsReview(result, "violations")
  )

  const issues = listIssues(withIssues)
  checkRules(withIssues, readRules(flags) ?? issues.map(({ rule }) => rule))

  if (withIssues.length > 0) {
    const reasons = Map.groupBy(issues, ({ story }) => story)

    await sendReview(open, {
      acceptedIssues: Object.fromEntries(
        [...reasons].map(([story, found]) => [story, Object.fromEntries(found.map(({ rule }) => [rule, reason]))])
      )
    })
  }

  await report(open, {
    title: withIssues.length === 0 ? "Nothing to ignore" : `Ignored ${countNewIssues(withIssues)}`,
    stories: [...Map.groupBy(withIssues, ({ storyId }) => storyId)].map(([story, modes]) => ({
      story: cleanText(story),
      parts: listNewIssues(modes).map(({ rule }) => rule)
    })),
    report: { ignored: issues, reason }
  })
}

/** Sets stories aside that change on their own, or takes them back, in the branch of a run in the dashboard. */
export async function markFlakyThere(
  names: readonly string[],
  flags: FlakyFlags & OtherRunFlags,
  keys: KeyStore = systemKeys
): Promise<void> {
  const isFlaky = !flags.off
  const open = await openRun(names, flags, keys)
  const storyIds = findStories(open.run.results, names, { run: "This run", options: open.options })

  if (findUnmarked(open.run, storyIds, isFlaky).length > 0) {
    await send(open, "flaky-stories", { method: "PUT", body: { storyIds, isFlaky } })
  }

  await report(open, {
    title: describeMark(storyIds.length, isFlaky),
    stories: storyIds.map((story) => ({ story: cleanText(story), parts: [] })),
    report: { stories: storyIds, flaky: isFlaky }
  })
}

/** Opens a run that someone can decide on. GitHub's own files are no help here, so this always needs a sign-in. */
async function openRun(
  /** Null for a command that is about the whole run. */
  names: readonly string[] | null,
  { run: name, project, all = false, json = false }: DecisionFlags & OtherRunFlags,
  keys: KeyStore
): Promise<OpenRun> {
  if (name === undefined) {
    throw new CommandError("Add --run to say which run you mean.", {
      code: "invalidOption",
      next: `refracto runs${repeatProject(project)}`
    })
  }

  const typed = `${repeatOption("run", name)}${repeatProject(project)}`

  if (all) {
    throw new CommandError("Name each story. --all only works for a run on this computer.", {
      code: "namesNeeded",
      next: `refracto status${typed} --json`
    })
  }

  if (names) {
    checkNames(names, {}, typed)
  }

  const dashboard = await openDashboard(project ?? readProjectOfRun(name), keys)
  const { run, mine, outcome, replacedBy } = await wait("Getting the run", loadDashboardRun(dashboard, name))

  if (outcome === "closed") {
    throw new CommandError("The pull request of this run was merged or closed, so nobody has to review it anymore.", {
      code: "runClosed"
    })
  }

  if (outcome === "replaced") {
    throw new CommandError("A newer run of this branch replaced this one.", {
      code: "runReplaced",
      next: `refracto status${replacedBy === null ? typed : repeatRun(replacedBy, { run: name, project })}`,
      nextReason: "See the newest one"
    })
  }

  return { dashboard, run, mine, json, options: repeatRun(run.id, { run: name, project }) }
}

const findNamed = ({ run, options }: OpenRun, names: readonly string[]) =>
  findByName(run.results, names, { run: "This run", options })

/** Fails for a story that nobody can approve, before anything is saved. */
function checkApproval(selected: readonly StoryResult[], open: OpenRun): void {
  const { options } = open
  const failed = selected.find((result) => hasNewFailure(result) || hasFailedAccessibility(result))

  if (failed) {
    throw new CommandError(`${failed.key} failed, so nobody can approve it.`, {
      code: "decisionRefused",
      next: `refracto show ${failed.key}${options}`,
      nextReason: "See what went wrong"
    })
  }

  const withIssue = selected.find(
    (result) =>
      needsReview(result, "image") &&
      needsReview(result, "violations") &&
      // One reason to ignore an issue is enough for everyone.
      (findOwn(open, result, "violations") ?? result.decisions.violations) !== "accepted"
  )

  if (withIssue) {
    throw new CommandError(
      `${withIssue.storyId} has a new accessibility issue. Ignore it with a reason first, or reject the story.`,
      {
        code: "decisionRefused",
        next: `refracto accessibility ${withIssue.storyId}${options}`,
        nextReason: "See the issue"
      }
    )
  }
}

function giveVerdict(results: readonly StoryResult[], verdict: Verdict): ReviewSubmission["verdicts"] {
  return Object.fromEntries(
    [...Map.groupBy(results, ({ storyId }) => storyId)].map(([story, modes]) => [
      story,
      Object.fromEntries(modes.map(({ mode }) => [mode, verdict]))
    ])
  )
}

const listModes = (results: readonly StoryResult[]) =>
  [...Map.groupBy(results, ({ storyId }) => storyId)].map(([story, modes]) => ({
    story: cleanText(story),
    parts: uniq(modes.map(({ mode }) => cleanText(mode)))
  }))

const sendReview = (
  open: OpenRun,
  {
    verdicts = {},
    acceptedIssues = {},
    note = ""
  }: Partial<Pick<ReviewSubmission, "acceptedIssues" | "note" | "verdicts">>
) => send(open, "review", { method: "POST", body: { verdicts, acceptedIssues, note } })

async function send({ dashboard, run }: OpenRun, path: string, question: ProjectQuestion): Promise<void> {
  const response = await wait("Saving", dashboard.ask(`runs/${encodeURIComponent(run.id)}/${path}`, question))

  if (!response) {
    throw new CommandError("You can't open this run anymore, or it's gone.", { code: "noRun" })
  }
}

/** The decision is saved by now, so not knowing how the run stands is no reason to fail. */
const load = ({ dashboard, run }: OpenRun) =>
  wait("Getting the run", loadDashboardRun(dashboard, run.id)).catch(() => null)

/** Says what was saved, and how the run stands now. */
async function report(
  open: OpenRun,
  { title, stories, report: details }: Made,
  found?: DashboardRunRecord | null
): Promise<void> {
  const { dashboard, json, options } = open
  const after = found === undefined ? await load(open) : found
  const run = after?.run ?? open.run
  const standing = after && findStanding(run)

  if (json) {
    const { outcome = "", replacedBy = null } = after ?? {}
    const described = describeDashboardRun(run, { projectAddress: dashboard.address, outcome, replacedBy })

    return printJson({
      ...details,
      run: { ...described, state: after?.outcome ?? null },
      left: standing?.left ?? null,
      approvalsWait: after && (holdsBackApprovals(run) || run.results.some(({ heldApprovals }) => heldApprovals))
    })
  }

  const view = {
    origin: describeOrigin(run, new Date()),
    title,
    stories,
    notes: standing ? describeStanding(after, standing.left) : [],
    next: standing ? suggestStory(standing, options) : []
  }

  print(drawDecision(view, await readTerminal(findTextStream())))
}

function describeStanding({ run, outcome, reviewers }: DashboardRunRecord, left: number): string[] {
  const waiting = left === 0 && outcome === "review" ? describeWaiting(reviewers) : null

  return [
    left === 0 ? "Nothing left to review." : `${plural(left, "story", "stories")} left to review.`,
    ...(waiting ? [waiting] : []),
    ...(holdsBackApprovals(run) ? ["Approvals only count once no story of this run is rejected or fails."] : [])
  ]
}

async function wait<Answer>(what: string, work: Promise<Answer>): Promise<Answer> {
  const output = findTextStream()

  return whileAsking(what, await readTerminal(output), output, work)
}
