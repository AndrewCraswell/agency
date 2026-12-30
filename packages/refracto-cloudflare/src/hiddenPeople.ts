import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import type { Author, RunRecord, RunReview } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import type { StartedRun, StartedRunStore } from "@better-apps/refracto/contracts/startedRun"
import type { BriefStore, RunBrief } from "@better-apps/refracto/review/briefStore"
import type { HiddenAuthor } from "@better-apps/refracto/review/local/describePerson"
import { matches } from "@better-apps/refracto/review/local/findRuns"
import { sendProblem } from "@better-apps/refracto/review/sendProblem"
import { changeSlices, headOf } from "@better-apps/refracto/slicedRun"
import type { Fingerprint } from "./fingerprint.ts"
import { shownName } from "./personName.ts"

/** Runs, and the ones that have no results yet. */
type Runs = RunStore & { started: StartedRunStore }

export interface HiddenPeopleOptions {
  /** Someone has another ID in each project, so nobody can tell that it is the same person. */
  projectId: string
  /** The one who is looking. They still see their own address. */
  email: string
  fingerprint: Fingerprint
}

/**
 * Runs know people by their address, and not everyone who can open a project may learn those. This leaves them out of what
 * someone reads. The saved runs stay as they are, so a change to a run must never start from one of these.
 */
export function hidePeople({ projectId, email, fingerprint }: HiddenPeopleOptions) {
  const addresses = new Map<string, string>()

  async function hide(author: Author): Promise<Author | HiddenAuthor> {
    if (author.email.toLowerCase() === email.toLowerCase()) {
      return author
    }

    const id = await fingerprint(`person in ${projectId}`, (author.email || author.name).toLowerCase())
    addresses.set(id, author.email)

    return { hiddenAs: id, name: shownName(author.name), email: "" }
  }

  const hideReviewer = async <Review extends RunReview>(review: Review): Promise<Review> => ({
    ...review,
    reviewer: review.reviewer && (await hide(review.reviewer))
  })

  async function hideInRun(run: RunRecord): Promise<RunRecord> {
    const { answers, author, review, beforeReview, earlyApprovals } = run

    return {
      ...run,
      author: author && (await hide(author)),
      review: review && (await hideReviewer(review)),
      ...(answers && { answers: await Promise.all(answers.map(hideReviewer)) }),
      ...(beforeReview && {
        beforeReview: {
          ...beforeReview,
          review: beforeReview.review && (await hideReviewer(beforeReview.review)),
          ...(beforeReview.answer && { answer: await hideReviewer(beforeReview.answer) })
        }
      }),
      ...(earlyApprovals && { earlyApprovals: await Promise.all(earlyApprovals.map(hideReviewer)) })
    }
  }

  /** Only what isn't about single results names people, so it's enough to find them once. */
  async function hideInSlices(run: SlicedRun): Promise<SlicedRun> {
    const { answers = [], author, beforeReview, earlyApprovals, review } = await hideInRun(headOf(run))

    return changeSlices(run, (slice) => ({
      ...slice,
      author,
      review,
      ...(slice.answers && {
        answers: slice.answers.map((answer, index) => ({ ...answer, reviewer: answers[index]!.reviewer }))
      }),
      ...(slice.beforeReview &&
        beforeReview && {
          beforeReview: {
            ...slice.beforeReview,
            review: beforeReview.review,
            ...(slice.beforeReview.answer &&
              beforeReview.answer && {
                answer: { ...slice.beforeReview.answer, reviewer: beforeReview.answer.reviewer }
              })
          }
        }),
      ...(earlyApprovals && { earlyApprovals })
    }))
  }

  const hideInStarted = async (run: StartedRun): Promise<StartedRun> => ({
    ...run,
    author: run.author && (await hide(run.author))
  })

  async function hideInBrief(brief: RunBrief): Promise<RunBrief> {
    const { answers, approvals, author, firstPictures, review } = brief

    return {
      ...brief,
      author: author && (await hide(author)),
      review: review && (await hideReviewer(review)),
      approvals: await Promise.all(approvals.map(hideReviewer)),
      ...(answers && { answers: await Promise.all(answers.map(hideReviewer)) }),
      ...(firstPictures && {
        firstPictures: {
          ...firstPictures,
          approval: firstPictures.approval && (await hideReviewer(firstPictures.approval))
        }
      })
    }
  }

  /** What a search finds would tell whose address it is. */
  const isHiddenAddress = (text: string) => shownName(text) !== text && text.toLowerCase() !== email.toLowerCase()

  return {
    hide,
    /** Finds the same runs, without the addresses. */
    hideInBriefs: ({ find, listApproved, ...rest }: BriefStore): BriefStore => ({
      ...rest,
      async listApproved(componentId, limit) {
        const found = await listApproved(componentId, limit)

        return Promise.all(
          found.map(async ({ run, ...change }) => ({
            ...change,
            run: { ...run, author: run.author && (await hide(run.author)) }
          }))
        )
      },
      async find(limit, filter) {
        if (filter?.author !== undefined && isHiddenAddress(filter.author)) {
          return { briefs: [], next: null }
        }

        const page = await find(limit, filter)
        const briefs = await Promise.all(page.briefs.map(hideInBrief))

        // The name of some people is their address, so it can match a part that is hidden here.
        return { ...page, briefs: briefs.filter((brief) => matches(brief, { author: filter?.author })) }
      }
    }),
    /** Finds the address again of someone whom this has hidden, for what the server itself has to look up. */
    findAddress: (id: string) => addresses.get(id) ?? null,
    /** Reads the same runs, without the addresses. */
    hideIn<Store extends Runs>(this: void, runs: Store): Store {
      const { started } = runs

      return {
        ...runs,
        async openRun(id) {
          const run = await runs.openRun(id)

          return run && hideInSlices(run)
        },
        openRuns: async (limit, filter) => Promise.all((await runs.openRuns(limit, filter)).map(hideInSlices)),
        async loadRun(id) {
          const run = await runs.loadRun(id)

          return run && hideInRun(run)
        },
        listRuns: async (limit, filter) => Promise.all((await runs.listRuns(limit, filter)).map(hideInRun)),
        async findNewestRun(branch) {
          const run = await runs.findNewestRun(branch)

          return run && hideInRun(run)
        },
        started: {
          ...started,
          async load(id) {
            const run = await started.load(id)

            return run && hideInStarted(run)
          },
          list: async (limit, after) => Promise.all((await started.list(limit, after)).map(hideInStarted))
        }
      }
    }
  }
}

interface Problem {
  message: string
}

/** The reason for a refusal can name whoever was faster, and someone without a name goes by their address. */
export async function hideInRefusal(answer: Response): Promise<Response> {
  const { message, ...rest }: Problem = await answer.json()

  return sendProblem(answer.status, shownName(message), rest)
}
