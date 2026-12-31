import { countBy, mapValues, omit, uniqBy } from "es-toolkit"
import { leadShot } from "../src/review/leadShot.ts"
import type {
  Change,
  FoundStories,
  ListPart,
  ReviewSubmission,
  RunDetails,
  RunOverview,
  StoryRow,
  StorySearch
} from "../src/review/model.ts"
import { groupPages, projectRow } from "../src/review/projectRow.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { findBlock, groupOf, REVIEW_GROUPS, verdictOf, type ReviewGroupId } from "../src/review/storyGroups.ts"
import { isShotWaiting, listScreenshots, NO_DECISIONS } from "../src/review/verdicts.ts"

type Parts = Pick<
  ReviewSource,
  "listFirstComponents" | "listNotCaptured" | "listRunStories" | "loadRunOverview" | "loadRunStory"
>

/** Answers what a review asks about a part of a run. The demo has all of its runs in memory. */
export function demoRunParts(loadRun: (id: string) => Promise<RunDetails | null>): Parts {
  return {
    async loadRunOverview(id) {
      const run = await loadRun(id)

      return run && describeOverview(run)
    },
    async listRunStories(id, search) {
      const run = await loadRun(id)

      return run && listStories(run, search)
    },
    async loadRunStory(id, storyId) {
      const run = await loadRun(id)

      return run?.changes.find((change) => change.id === storyId) ?? null
    },
    async listFirstComponents(id, part) {
      const run = await loadRun(id)

      return run && takePart(run.isFirst ? listComponents(run) : [], part)
    },
    async listNotCaptured(id, part) {
      const run = await loadRun(id)

      return (
        run &&
        takePart(
          (run.notCaptured?.components ?? []).map(({ stories, ...component }) => ({
            ...component,
            storyCount: stories.length
          })),
          part
        )
      )
    }
  }
}

/** Names every screenshot that a review approves without naming it. */
export function nameReady(
  changes: readonly Change[],
  { approvesReady, ...submission }: ReviewSubmission
): ReviewSubmission {
  const { leavesOpen = {} } = approvesReady ?? {}

  const ready = changes.map(({ id, ...change }) => {
    const open = approvesReady
      ? describeRow({ id, ...change }).ready.filter((mode) => !leavesOpen[id]?.includes(mode))
      : []

    return [
      id,
      { ...Object.fromEntries(open.map((mode) => [mode, "approved" as const])), ...submission.verdicts[id] }
    ] as const
  })

  return { ...submission, verdicts: { ...submission.verdicts, ...Object.fromEntries(ready) } }
}

const takePart = <Item>(items: readonly Item[], { count, from }: ListPart) => items.slice(from, from + count)

function describeOverview(run: RunDetails): RunOverview {
  const waiting = listScreenshots(run.changes).filter((screenshot) => isShotWaiting(screenshot, NO_DECISIONS))
  const tabs = countBy(waiting, (screenshot) => findBlock(screenshot, NO_DECISIONS)?.tab ?? "ready")

  return {
    ...omit(run, ["changes", "isFirst", "notCaptured", "preview"]),
    groups: countGroups(run.changes.map(describeRow)),
    allFailedToLoad: waiting.every((item) => !item.shot.hasFailed || item.change.failure !== null),
    failedStoryCount: new Set(waiting.filter((item) => item.shot.hasFailed).map((item) => item.change.id)).size,
    failedCount: tabs.tests ?? 0,
    waitingCount: waiting.length,
    readyCount: tabs.ready ?? 0,
    heldByIssuesCount: tabs.accessibility ?? 0,
    seen: "all demo",
    notCaptured: run.notCaptured && {
      since: run.notCaptured.since,
      componentCount: run.notCaptured.components.length
    },
    firstComponentCount: run.isFirst ? listComponents(run).length : null
  }
}

function listStories(run: RunDetails, search: StorySearch): FoundStories {
  const { count, from, group, text } = search
  const wanted = text.trim().toLowerCase()

  const rows = run.changes
    .filter(
      (change) =>
        !search.brokenOnly ||
        change.shots.some((shot) => shot.hasFailed) ||
        change.issues.some((issue) => !issue.canAccept && Object.values(issue.states).includes("new"))
    )
    .map((change) => {
      const row = describeRow(change)

      return {
        ...row,
        ...projectRow(
          row.id,
          row,
          search,
          change.shots.some((shot) => shot.verdict === "rejected")
        )
      }
    })
    .filter((row) => !search.verdict || search.verdict === row.verdict)
    .filter(({ subtitle, title }) => `${title} ${subtitle}`.toLowerCase().includes(wanted))

  const layout = groupPages()
  const counts = new Map<ReviewGroupId, number>()

  for (const row of rows) {
    const index = counts.get(row.group) ?? 0
    layout.add(row.group, row.title, index)
    counts.set(row.group, index + 1)
  }

  return {
    pages: layout.pages,
    position: locate(rows, search.locate),
    groups: countGroups(rows),
    stories: REVIEW_GROUPS.filter((id) => !group || group === id)
      .flatMap((id) => rows.filter((row) => row.group === id))
      .slice(from, from + count)
  }
}

function locate(rows: readonly StoryRow[], id: string | undefined) {
  const found = rows.find((row) => row.id === id)

  return found && { group: found.group, index: rows.filter((row) => row.group === found.group).indexOf(found) }
}

function countGroups(rows: readonly StoryRow[]): Readonly<Record<ReviewGroupId, number>> {
  const counts = countBy([...rows], ({ group }) => group)

  return mapValues({ attention: 0, change: 0, flaky: 0, known: 0, done: 0 }, (none, group) => counts[group] ?? none)
}

function describeRow(change: Change): StoryRow {
  const { id, kind, subtitle, title } = change
  const lead = leadShot(change)
  const waiting = listScreenshots([change]).filter((screenshot) => isShotWaiting(screenshot, NO_DECISIONS))
  const ready = waiting.filter((screenshot) => !findBlock(screenshot, NO_DECISIONS))
  const block = waiting.map((screenshot) => findBlock(screenshot, NO_DECISIONS)).find((found) => found !== null) ?? null
  const group = groupOf(change, NO_DECISIONS)

  return {
    id,
    title,
    subtitle,
    kind,
    group: group === "change" && block ? "attention" : group,
    picture: lead?.after ?? lead?.before ?? null,
    verdict: verdictOf(change, NO_DECISIONS),
    block,
    waiting: waiting.map(({ shot }) => shot.id),
    ready: ready.map(({ shot }) => shot.id)
  }
}

function listComponents({ changes }: RunDetails) {
  return uniqBy(changes, ({ title }) => title)
    .map((first) => ({
      name: first.title,
      kind: first.kind,
      storyCount: changes.filter(({ title }) => title === first.title).length,
      storyId: first.id,
      picture: describeRow(first).picture
    }))
    .toSorted((one, other) => (one.name.toLowerCase() < other.name.toLowerCase() ? -1 : 1))
}
