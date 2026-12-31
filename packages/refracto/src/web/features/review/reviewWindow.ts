import type { Change, RunOverview, RowDecision, ReviewSubmission } from "../../../review/model.ts"
import { findBlock, groupOf, verdictOf } from "../../../review/storyGroups.ts"
import {
  countScreenshots,
  isShotWaiting,
  listScreenshots,
  NO_DECISIONS,
  verdictOfShot
} from "../../../review/verdicts.ts"
import type { Draft } from "../../shared/state/drafts.ts"

export function listEdits(draft?: Draft) {
  if (!draft) {
    return {}
  }

  const entries = Object.entries(draft.edited ?? {})

  return {
    approveAll: Boolean(draft.approvedVersion),
    edits: entries.length ? Object.fromEntries(entries.map(([id, edit]) => [id, edit.row])) : undefined
  }
}

/** Apply the rule only to modes ready in the saved run. An explicit decision or undo takes precedence. */
export function visibleDraft(draft: Draft, changes: readonly Change[]): Draft {
  if (!draft.approvedVersion) {
    return draft
  }

  const verdicts = { ...draft.verdicts }

  for (const change of changes) {
    const modes = { ...verdicts[change.id] }

    for (const shot of change.shots) {
      const item = { change, shot }

      if (modes[shot.id] === undefined && isShotWaiting(item, NO_DECISIONS) && !findBlock(item, NO_DECISIONS)) {
        modes[shot.id] = "approved"
      }
    }

    verdicts[change.id] = modes
  }

  return { ...draft, verdicts }
}

function describe(change: Change, draft: Draft): RowDecision {
  const waiting = listScreenshots([change]).filter((item) => isShotWaiting(item, draft))
  const block = waiting.map((item) => findBlock(item, draft)).find(Boolean) ?? null
  const group = groupOf(change, draft)

  return {
    group: group === "change" && block ? "attention" : group,
    block,
    verdict: verdictOf(change, draft),
    waiting: waiting.map(({ shot }) => shot.id),
    ready: waiting.filter((item) => !findBlock(item, draft)).map(({ shot }) => shot.id)
  }
}

/** Keep only the contribution of each edited story to the totals. Never persist pictures or test output. */
export function recordEdits(draft: Draft, changes: readonly Change[]): Draft {
  const edited = { ...draft.edited }
  const visible = visibleDraft(draft, changes)
  const empty = { ...NO_DECISIONS, note: "" }

  for (const change of changes) {
    // Derive these again on every edit so undoing a reason also undoes the approval it implied.
    const issueApprovals: string[] = []

    for (const shot of change.shots) {
      if (
        shot.toDecide === "issues" &&
        !shot.verdict &&
        !draft.verdicts[change.id]?.[shot.id] &&
        verdictOfShot({ change, shot }, draft) === "approved"
      ) {
        issueApprovals.push(shot.id)
      }
    }

    const size = change.size ?? 1
    const saved = describe(change, empty)
    edited[change.id] = {
      before: countScreenshots([change], empty),
      after: countScreenshots([change], visible),
      ...(issueApprovals.length && { issueApprovals }),
      size,
      readyBefore: saved.ready.length ? (change.size ?? saved.ready.length) : 0,
      row: describe(change, visible)
    }
  }

  return { ...draft, edited }
}

export function totals(run: RunOverview, draft: Draft) {
  const counts = { ...run.counts, open: run.waitingCount }
  let remaining = run.readyCount
  let editedReady = 0

  for (const { before, after, readyBefore, row, size } of Object.values(draft.edited ?? {})) {
    for (const kind of ["approved", "rejected", "open"] as const) {
      counts[kind] += after[kind] - before[kind]
    }

    remaining -= readyBefore

    if (row.ready.length) {
      editedReady += size === 1 ? row.ready.length : size
    }
  }

  if (draft.approvedVersion) {
    counts.approved += remaining
    counts.open -= remaining
    remaining = 0
  }

  counts.changed = counts.approved + counts.rejected + counts.open

  return { counts, ready: remaining + editedReady }
}

/** Name only explicit choices. In particular the server hasn't seen issues ignored in this draft yet. */
export function submissionFor(
  draft: Draft,
  changes: readonly Change[]
): Pick<ReviewSubmission, "verdicts" | "approvesReady"> {
  const choices = new Map<string, Record<string, "approved" | "rejected">>()
  const exceptions = new Map<string, string[]>()

  function decide(id: string, mode: string, value: "approved" | "rejected") {
    choices.set(id, { ...choices.get(id), [mode]: value })
  }

  for (const [id, edit] of Object.entries(draft.edited ?? {})) {
    for (const mode of edit.issueApprovals ?? []) {
      decide(id, mode, "approved")
    }
  }

  for (const [id, modes] of Object.entries(draft.verdicts)) {
    for (const [mode, value] of Object.entries(modes)) {
      if (value) {
        decide(id, mode, value)
      }

      if (value === null && !choices.get(id)?.[mode]) {
        exceptions.set(id, [...(exceptions.get(id) ?? []), mode])
      }
    }
  }

  for (const item of listScreenshots(changes)) {
    const verdict = verdictOfShot(item, draft)

    if (verdict) {
      decide(item.change.id, item.shot.id, verdict)
    }
  }

  const verdicts = Object.fromEntries(choices)
  const leavesOpen = Object.fromEntries(exceptions)

  return { verdicts, ...(draft.approvedVersion && { approvesReady: { seen: draft.approvedVersion, leavesOpen } }) }
}

export function approveWindow(draft: Draft, seen: string): Draft {
  const verdicts = { ...draft.verdicts }
  const edited = { ...draft.edited }

  for (const [id, edit] of Object.entries(edited)) {
    const { row } = edit

    if (!row.ready.length) {
      continue
    }

    const modes = { ...verdicts[id] }

    for (const mode of row.ready) {
      modes[mode] = "approved"
    }

    verdicts[id] = modes
    const amount = edit.size === 1 ? row.ready.length : edit.size
    const waiting = row.waiting.filter((mode) => !row.ready.includes(mode))
    edited[id] = {
      ...edit,
      after: { ...edit.after, approved: edit.after.approved + amount, open: edit.after.open - amount },
      row: {
        ...row,
        ready: [],
        waiting,
        ...(!waiting.length && {
          group: "done",
          verdict: edit.after.rejected > 0 ? "rejected" : "approved",
          block: null
        })
      }
    }
  }

  return { ...draft, approvedVersion: seen, edited, verdicts }
}
