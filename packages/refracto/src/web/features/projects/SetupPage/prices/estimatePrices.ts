import type { ProjectUsage } from "../../../../../review/model.ts"
import { CHROMATIC, CHROMATIC_PRICES_READ_AT, PRICES_LAST_DAYS, REFRACTO, type Plan, type PriceList } from "./prices.ts"

export interface Usage {
  /** In a month. */
  runs: number
  stories: number
  /** How many screen sizes each story has. */
  sizes: number
  /** The percentage of stories that a run usually has to capture. */
  changed: number
}

/** What one month costs, and why. */
export interface Bill {
  /** How many pictures the plan counts. */
  counted: number
  plan: Plan
  /** How many of them the plan doesn't cover. */
  extra: number
  price: number
}

export interface Comparison {
  pictures: number
  /** When a run captures what usually changed, and when it captures everything. */
  usual: { chromatic: Bill; refracto: Bill }
  all: { chromatic: Bill; refracto: Bill }
}

/**
 * Large open-source projects have 5 to 13 stories in a file. Of the seven that were built to test Refracto, the one in
 * the middle has 6.
 */
const STORIES_IN_A_FILE = 6

const RUNS_WITHOUT_PUSHES = 100
const USUAL_CHANGED = 5
const DAY_MS = 24 * 60 * 60 * 1000

/** The numbers to start with. The stories are null when nobody knows how many files they are in. */
export function guessUsage({ pushes, storyFiles }: ProjectUsage): Omit<Usage, "stories"> & { stories: number | null } {
  return {
    runs: pushes || RUNS_WITHOUT_PUSHES,
    stories: storyFiles === null ? null : Number((storyFiles * STORIES_IN_A_FILE).toPrecision(2)),
    sizes: 1,
    changed: USUAL_CHANGED
  }
}

export function comparePrices({ runs, stories, sizes, changed }: Usage): Comparison {
  const pictures = runs * stories * sizes

  const billsAt = (percent: number) => ({
    chromatic: findBill(CHROMATIC, pictures, percent),
    refracto: findBill(REFRACTO, pictures, percent)
  })

  return { pictures, usual: billsAt(changed), all: billsAt(100) }
}

/** Whether someone read Chromatic's prices lately. */
export function arePricesRecent(now: number): boolean {
  return now - Date.parse(CHROMATIC_PRICES_READ_AT) < PRICES_LAST_DAYS * DAY_MS
}

/** Takes the plan that is the cheapest for this many pictures. */
function findBill({ plans, unchangedCountsAs }: PriceList, pictures: number, changed: number): Bill {
  const captured = (pictures * changed) / 100
  const counted = Math.round(captured + (pictures - captured) * unchangedCountsAs)

  const bills = plans.flatMap((plan): Bill[] => {
    const extra = Math.max(0, counted - plan.pictures)

    return extra > 0 && plan.extraPicture === null
      ? []
      : [{ counted, plan, extra, price: Math.round(plan.price + extra * (plan.extraPicture ?? 0)) }]
  })

  return bills.reduce((best, bill) => (bill.price < best.price ? bill : best))
}
