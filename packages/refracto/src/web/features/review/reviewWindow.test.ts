import { it, expect } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { EMPTY_DRAFT } from "../../shared/state/drafts.ts"
import { sampleChange } from "../../testing/samples.ts"
import { approveWindow, recordEdits, totals, visibleDraft, submissionFor, listEdits } from "./reviewWindow.ts"

it("keeps one approval for a large run and reopens a single exception", async () => {
  const source = createDemoSource({ isCrowded: true })
  const overview = await source.loadRunOverview("1050")

  if (!overview) {
    throw new Error("Missing demo run")
  }

  const all = approveWindow(EMPTY_DRAFT, overview.seen)
  const rows = await source.listRunStories("1050", { text: "", from: 0, count: 1, group: "change" })
  const first = rows?.stories[0]

  if (!first?.ready[0]) {
    throw new Error("Missing ready mode")
  }

  const change = await source.loadRunStory("1050", first.id)

  if (!change) {
    throw new Error("Missing demo story")
  }

  const mode = first.ready[0]
  expect(visibleDraft(all, [change]).verdicts[first.id]?.[mode]).toBe("approved")
  const next = recordEdits({ ...all, verdicts: { [first.id]: { [mode]: null } } }, [change])
  expect(totals(overview, next).counts.open).toBe(overview.waitingCount - overview.readyCount + 1)
  expect(totals(overview, next).ready).toBe(1)
  expect(submissionFor(next, [])).toEqual({
    verdicts: {},
    approvesReady: { seen: overview.seen, leavesOpen: { [first.id]: [mode] } }
  })

  const found = await source.listRunStories("1050", {
    text: first.title,
    count: 1,
    from: 0,
    group: "change",
    ...listEdits(next)
  })

  expect(found?.stories[0]?.id).toBe(first.id)
})

it("names pictures made ready by ignoring the last new issue in this review", () => {
  const change = sampleChange("button--form")
  const reasons = Object.fromEntries(change.issues.map((issue) => [issue.id, "Known issue"]))
  const next = recordEdits({ ...EMPTY_DRAFT, acceptedIssues: { [change.id]: reasons } }, [change])
  const sent = submissionFor(approveWindow(next, "seen"), [])
  expect(Object.values(sent.verdicts[change.id] ?? {})).toContain("approved")
})
