import { mapValues, orderBy } from "es-toolkit"
import { expect, it } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { saveAnswer, type Asked } from "../engine/answers.ts"
import { saveReview } from "../engine/decisions.ts"
import { leadShot } from "../review/leadShot.ts"
import { briefRun } from "../review/local/briefRun.ts"
import { findChange } from "../review/local/describeChanges.ts"
import { describeOverview, describeRun } from "../review/local/describeRun.ts"
import { listStories } from "../review/local/listStories.ts"
import { createPictureFinder } from "../review/local/pictures.ts"
import { showOwnDecisions, viewRunAs } from "../review/local/showOwnDecisions.ts"
import { toDecisions } from "../review/local/toDecisions.ts"
import type { Change, Person, ReadyApproval, StoryRow } from "../review/model.ts"
import { findBlock, groupOf, REVIEW_GROUPS, verdictOf, type ReviewGroupId } from "../review/storyGroups.ts"
import { isShotWaiting, listScreenshots, NO_DECISIONS } from "../review/verdicts.ts"
import { changeSlices, sliceRun } from "../slicedRun.ts"
import { chooseShared, chooseSingle, PEOPLE, startOrder, take, type Reader } from "./randomOrders.ts"

const PARTS = [0, 1, 2, 3]
const ORDERS = 16
const STEPS = 8
const PAGE = 3
const EVERYTHING = { text: "", from: 0, count: 200 }
const ME: Person = { id: "kat@example.com", name: "Kat", email: "kat@example.com" }

/** Every picture is there, and as large as all others. */
const pictures = createPictureFinder({
  name: "test",
  read: async () => null,
  write: async () => {
    throw new Error("This test saves no pictures.")
  }
})

const findPicture = async (hash: string, background: string) => ({
  url: `/api/pictures/${hash}`,
  width: 1,
  height: 1,
  scale: 1,
  background
})

const showPicture: typeof pictures.show = async ({ image }, background) => findPicture(image, background)

/** Puts a story into its group the way the page of a run does, which has every story with all of its pictures. */
function describeRow(change: Change): StoryRow {
  const { id, kind, subtitle, title } = change
  const waiting = listScreenshots([change]).filter((screenshot) => isShotWaiting(screenshot, NO_DECISIONS))
  const blocks = waiting.map((screenshot) => findBlock(screenshot, NO_DECISIONS))
  const block = blocks.find((found) => found !== null) ?? null
  const group = groupOf(change, NO_DECISIONS)
  const lead = leadShot(change)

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
    ready: waiting.flatMap(({ shot }, index) => (blocks[index] ? [] : [shot.id]))
  }
}

interface SeenRun {
  personId: string | null
  approval: ReadyApproval
  /** Each screenshot that was ready, as the ID of its story and its mode. */
  ready: ReadonlySet<string>
}

const listReady = (rows: readonly StoryRow[]) => rows.flatMap(({ id, ready }) => ready.map((mode) => `${id}/${mode}`))

/** Compares everything that the page of a run asks for with what it would find in the whole run. */
async function comparePage(paged: SlicedRun, whole: RunRecord, personId: string | null): Promise<SeenRun> {
  const show = async (run: SlicedRun) => (personId === null ? run : showOwnDecisions(run, personId))
  const [run, wholeRun] = [await show(paged), await show(sliceRun(whole))]
  const { changes: listed, isFirst, notCaptured, preview: _, ...summary } = await describeRun(wholeRun, ME, findPicture)
  const changes: Change[] = []

  for await (const change of listed) {
    changes.push(change)
  }

  const rows = orderBy(changes.map(describeRow), [({ group }) => REVIEW_GROUPS.indexOf(group), "id"], ["asc", "asc"])
  const inGroup = (group: ReviewGroupId) => rows.filter((row) => row.group === group)
  const groups = { attention: 0, change: 0, flaky: 0, known: 0, done: 0 }
  const counts = mapValues(groups, (none, group) => none + inGroup(group).length)

  const {
    seen,
    readyCount,
    heldByIssuesCount: __,
    ...overview
  } = await describeOverview(run, ME, {
    reviewing: undefined,
    isOwnView: run !== paged
  })

  const waiting = listScreenshots(changes).filter((item) => isShotWaiting(item, NO_DECISIONS))
  const failed = waiting.filter(({ shot }) => shot.hasFailed)
  expect(overview).toEqual({
    ...summary,
    groups: counts,
    firstComponentCount: null,
    notCaptured: null,
    waitingCount: waiting.length,
    failedCount: failed.length,
    failedStoryCount: new Set(failed.map(({ change }) => change.id)).size,
    allFailedToLoad: failed.every(({ change }) => change.failure !== null)
  })
  expect([isFirst, notCaptured]).toEqual([false, null])
  expect(readyCount).toBe(listReady(rows).length)
  expect(await listStories(run, EVERYTHING, showPicture)).toEqual({ groups: counts, stories: rows })

  for (const group of REVIEW_GROUPS) {
    const pages: StoryRow[] = []

    for (let from = 0; from <= counts[group]; from += PAGE) {
      pages.push(...(await listStories(run, { text: "", group, from, count: PAGE }, showPicture)).stories)
    }

    expect(pages).toEqual(inGroup(group))
  }

  const text = " Part-C "
  const matches = rows.filter(({ title }) => title.toLowerCase().includes("part-c"))
  expect((await listStories(run, { ...EVERYTHING, text }, showPicture)).stories).toEqual(matches)

  for (const change of changes.slice(0, PAGE)) {
    expect(await findChange(run, change.id, findPicture)).toEqual(change)
  }

  return { personId, approval: { seen }, ready: new Set(seen === "nothing" ? [] : listReady(rows)) }
}

/** Approves what was ready in a run that someone has opened before, once by a rule and once by naming each screenshot. */
async function approveReady(
  { personId, approval, ready }: SeenRun,
  { paged, whole, asked }: { paged: Reader; whole: Reader; asked: readonly Asked[] | null }
) {
  const name = personId ?? "ada"
  const review = { reviewer: { name, email: `${name}@example.com` }, submittedAt: "2026-01-02", note: "" }
  const latest = sliceRun(await whole.load())
  // What someone has rejected themself stays that way, even while it's only an opinion.
  const own = personId === null ? latest : changeSlices(latest, (slice) => viewRunAs(slice, personId))
  const { stories } = await listStories(own, EVERYTHING, showPicture)

  const verdicts = Object.fromEntries(
    stories.map((row) => [
      row.id,
      Object.fromEntries(
        row.ready.flatMap((mode) => (ready.has(`${row.id}/${mode}`) ? [[mode, "approved" as const]] : []))
      )
    ])
  )

  const send = (reader: Reader, submission: { verdicts: typeof verdicts; approvesReady?: ReadyApproval }) =>
    take(async (records, run) => {
      const decided = await toDecisions(
        (await records.openRun(run.id))!,
        { acceptedIssues: {}, note: "", ...submission },
        { findPicture, myId: personId ?? undefined }
      )

      return personId !== null && asked
        ? saveAnswer(records, run, decided, review, run, { personId, asked })
        : saveReview(records, run, decided, review, run)
    }, reader)

  expect(await send(paged, { verdicts: {}, approvesReady: approval })).toBe(await send(whole, { verdicts }))
}

/** Looks at a run and decides about it in one random order. Returns the first difference, or null when there is none. */
async function play(seed: number): Promise<string | null> {
  const { asked, chance, paged, run, whole } = await startOrder(seed)
  const seen: SeenRun[] = []

  for (let at = 0; at < STEPS; at += 1) {
    const latest = await whole.load()

    try {
      const opened = (await paged.records.openRun(run.id))!
      seen.push(await comparePage(opened, latest, asked ? chance.pick(PEOPLE) : null))
      expect(await briefRun(opened, findPicture)).toEqual(await briefRun(sliceRun(latest), findPicture))

      if (chance.happens(0.4)) {
        await approveReady(chance.pick(seen), { asked, paged, whole })
      } else {
        const step = asked ? chooseShared(chance, latest, { asked, at }) : chooseSingle(chance, latest, at)
        await take(step, paged)
        await take(step, whole)
      }

      expect(await paged.load()).toEqual(await whole.load())
    } catch (error) {
      return [`order ${seed}, step ${at}`, error instanceof Error ? error.message : ""].join("\n")
    }
  }

  return null
}

it.each(PARTS)(
  "finds the same in the parts of a run as in the whole of it, and approves only what someone saw (part %i)",
  async (part) => {
    for (let seed = part; seed < ORDERS; seed += PARTS.length) {
      expect(await play(seed)).toBeNull()
    }
  },
  60_000
)
