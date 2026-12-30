import { maxBy } from "es-toolkit"
import { isOnMain, MAIN_BRANCHES } from "../../engine/mainBranch.ts"
import type { BriefFilter, BriefStore, RunBrief } from "../briefStore.ts"

type Briefs = Pick<BriefStore, "find">

/** Lists the newest runs of every story. Runs of named stories take up room in what a store reads, so this goes on past them. */
export async function listBriefs(briefs: Briefs, most: number, filter: BriefFilter = {}): Promise<readonly RunBrief[]> {
  const page = await briefs.find(most, filter)
  const found = [...page.briefs]
  let { next } = page

  while (next !== null && found.length < most) {
    const further = await briefs.find(most - found.length, { ...filter, before: next })
    found.push(...further.briefs)
    next = further.next
  }

  return found
}

/**
 * Finds the newest run of the main branch, or the newest one before another run. A busy project can have saved hundreds of
 * other runs since, so this asks for the branch.
 */
export async function findNewestOnMain(briefs: Briefs, before?: string): Promise<RunBrief | null> {
  const newest = await Promise.all(MAIN_BRANCHES.map((branch) => listBriefs(briefs, 1, { branch, before })))

  return maxBy(newest.flat(), ({ startedAt }) => Date.parse(startedAt)) ?? null
}

/** Picks the run that shows the project as it is now: the newest on the main branch, or else the newest of all. */
export async function findMainRun(briefs: Briefs, newest: readonly RunBrief[]): Promise<RunBrief | null> {
  return newest.find(isOnMain) ?? (await findNewestOnMain(briefs)) ?? newest[0] ?? null
}
