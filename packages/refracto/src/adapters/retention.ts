import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { isEqual } from "es-toolkit"
import type { DeletableObjects, ObjectStore } from "../contracts/objectStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { listPictures } from "../listPictures.ts"
import { RetentionPolicy, type HistoryState } from "../retentionPolicy.ts"
import { findLooks } from "../review/local/findPictures.ts"
import type { RunPage } from "../runPage.ts"
import { parseManifest } from "./manifests.ts"
import { nameFor, RUNS, runIndexes, runsIn, STARTED } from "./objectStorage.ts"
import { PAGES, pagesIn, type PageRef } from "./pageTree.ts"
import type { SavedRun } from "./savedRun.ts"

const all = Number.MAX_SAFE_INTEGER

export async function baselineImages(directory: string) {
  const images = new Set<string>()
  const names = await readdir(directory, { recursive: true })

  for (const name of names.filter((file) => file.endsWith(".json"))) {
    const file = path.join(directory, name)
    const manifest = parseManifest(await readFile(file, "utf8"), file)

    for (const entry of Object.values(manifest.entries)) {
      if (entry.image) {
        images.add(entry.image)
      }

      if (entry.ignored) {
        images.add(entry.ignored.image)
      }
    }
  }

  if (!images.size) {
    throw new Error("Cannot collect images without the main baselines.")
  }

  return images
}

type Options = {
  policy: RetentionPolicy
  now: number
  baselines: ReadonlySet<string>
  pullRequest: (number: number) => Promise<HistoryState>
  /** Recheck the trusted publisher immediately before committing the plan. */
  isIdle: () => Promise<boolean>
  hasPreview: (id: string) => Promise<boolean>
  removePreview: (number: number, id: string) => Promise<void>
}

function auditChange(result: StoryResult, run: RunRecord) {
  const { key, outcome, decisions } = result

  if (outcome.status === "failed" || (outcome.status === "captured" && outcome.visual.status === "unchanged")) {
    return []
  }

  const { before, after } = findLooks(result)

  const reviewers = run.answers?.flatMap(({ reviewer, personId, submittedAt, decisions: own }) => {
    const decision = own[key]?.image

    return decision ? [{ reviewer, personId, submittedAt, decision }] : []
  })

  return [{ key, before: before?.image ?? null, after: after?.image ?? null, decision: decisions.image, reviewers }]
}

/** Only keep evidence about visually changed stories. The source commit author comes from the trusted workflow event. */
async function archive(objects: ObjectStore, run: RunRecord) {
  const changes = run.results.flatMap((result) => auditChange(result, run))

  if (!changes.length) {
    return
  }

  const { id, commit, pullRequest, review, earlyApprovals } = run
  const started = await runsIn(objects).started.load(id)

  const evidence = {
    id,
    commit,
    pullRequest: pullRequest!.number,
    author: started?.author ?? null,
    review: review && { reviewer: review.reviewer, submittedAt: review.submittedAt },
    earlyApprovals: earlyApprovals?.map(({ reviewer, submittedAt }) => ({ reviewer, submittedAt })),
    changes
  }

  const saved = await objects.write(
    `audit/${pullRequest!.number}/${id}.json`,
    new TextEncoder().encode(JSON.stringify(evidence)),
    { contentType: "application/json" }
  )

  if (!saved) {
    throw new Error("Could not archive the review.")
  }
}

/** Visit each shared page once per set. Only result pages contain image references. */
function references(objects: ObjectStore) {
  const pages = pagesIn(objects)
  const keys = new Set<string>()
  const images = new Set<string>()

  async function visit(ref: PageRef | null | undefined, results = false): Promise<void> {
    if (!ref || keys.has(PAGES + ref.hash)) {
      return
    }

    keys.add(PAGES + ref.hash)

    if (ref.isIndex) {
      for (const child of await pages.read<PageRef[]>(ref.hash)) {
        await visit(child, results)
      }
    } else if (results) {
      const page = await pages.read<RunPage>(ref.hash)

      for (const result of page.results) {
        for (const image of listPictures({ durationMs: 0, ...result })) {
          images.add(image)
        }
      }
    }
  }

  return {
    keys,
    images,
    async add(run: SavedRun) {
      await visit(run.changes, true)
      await visit(run.settled, true)

      if (run.examples) {
        await visit({ hash: run.examples, first: "" }, true)
      }

      await visit(run.lines)
      await visit(run.firstComponents?.pages)
      await visit(run.notCaptured?.pages)
    }
  }
}

/** Run in a quiet maintenance window with no concurrent publishers. Never sweep arbitrary unreferenced bucket objects. */
export async function pruneHistory(objects: DeletableObjects, options: Options) {
  const snapshot = async () => Promise.all([objects.list(RUNS, all), objects.list(STARTED, all)])
  const initial = await snapshot()
  const records = runsIn(objects)
  const heads = new Map<string, SavedRun>()
  const main = new Set<string>()

  for (const { key } of initial[0]) {
    const file = await objects.read(key)

    if (!file) {
      return
    }

    const saved: SavedRun = JSON.parse(new TextDecoder().decode(file.bytes))
    const { head } = saved

    if (key !== RUNS + nameFor(head.id)) {
      throw new Error("Run identity mismatch.")
    }

    heads.set(head.id, saved)

    if (RetentionPolicy.isOnMain(head) && !head.onlyStories && !head.pullRequest) {
      main.add(head.commit)
    }
  }

  const expired = new Set<string>()
  const previews = new Map<string, number>()
  const states = new Map<number, HistoryState>()
  const keptRuns = new Set<number>()
  const keptPreviews = new Set<number>()
  const ids = new Set([...heads.keys(), ...(await records.started.listIds(all))])

  for (const id of [...ids].sort(RetentionPolicy.compareRuns).reverse()) {
    const head = heads.get(id)?.head

    if (head && (RetentionPolicy.isOnMain(head) || !head.pullRequest || head.onlyStories)) {
      continue
    }

    const started = await records.started.load(id)
    const number = started?.pullRequest?.number

    if (
      !started ||
      !number ||
      RetentionPolicy.isOnMain(started) ||
      (head && (head.pullRequest?.number !== number || head.commit !== started.commit))
    ) {
      continue
    }

    const state = states.get(number) ?? (await options.pullRequest(number))
    states.set(number, state)
    const hasPreview = await options.hasPreview(id)

    const decision = options.policy.decide(
      {
        pullRequest: state,
        startedAt: started.startedAt,
        mainCommits: main,
        isLatestRun: Boolean(head) && !keptRuns.has(number),
        isLatestPreview: hasPreview && !keptPreviews.has(number)
      },
      options.now
    )

    if (head) {
      keptRuns.add(number)
    }

    if (hasPreview) {
      keptPreviews.add(number)
    }

    if (decision.removePreview && (hasPreview || started.hasStopped || decision.removeRun)) {
      previews.set(id, number)
    }

    if (decision.removeRun && (head || started.hasStopped)) {
      expired.add(id)
    }
  }

  if (!expired.size && !previews.size) {
    return
  }

  const keep = references(objects)
  const remove = references(objects)

  if (expired.size) {
    for (const [id, saved] of heads) {
      await (expired.has(id) ? remove : keep).add(saved)
    }
  }

  if (!isEqual(initial, await snapshot()) || !(await options.isIdle())) {
    return
  }

  for (const [number, state] of states) {
    if (state.state !== "open" && !isEqual(state, await options.pullRequest(number))) {
      return
    }
  }

  for (const [id, number] of previews) {
    await options.removePreview(number, id)
  }

  for (const id of expired) {
    const run = await records.loadRun(id)

    if (run) {
      await archive(objects, run)
    }
  }

  // Uploading the audit and removing old Storybooks can take minutes. A new run may now share a candidate.
  if (!expired.size || !isEqual(initial, await snapshot()) || !(await options.isIdle())) {
    return
  }

  for (const id of expired) {
    const head = heads.get(id)?.head

    if (head) {
      await objects.delete(runIndexes(head))
    }

    await objects.delete([RUNS + nameFor(id), STARTED + nameFor(id)])
  }

  const unused = [...remove.keys].filter((key) => !keep.keys.has(key))

  for (const hash of remove.images) {
    if (/^[a-f0-9]{64}$/.test(hash) && !options.baselines.has(hash) && !keep.images.has(hash)) {
      unused.push(`images/${hash}.png`, `previews/${hash}.webp`)
    }
  }

  await objects.delete(unused)
}
