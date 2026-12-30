import { AsyncLocalStorage } from "node:async_hooks"

/** What an answer can wait for. A browser shows these names to everyone, so they never say whom or what it was about. */
type Step = "access" | "files" | "newRows" | "project" | "pullRequests" | "reviewers" | "rows" | "session" | "started"

interface Timing {
  startsAt: number
  endsAt: number
  count: number
}

const requests = new AsyncLocalStorage<Map<Step, Timing>>()

/** Measures one step of the request that this belongs to. Several of the same count from the first start to the last end. */
export async function timed<Result>(step: Step, work: () => Promise<Result>): Promise<Result> {
  const timings = requests.getStore()
  const startsAt = performance.now()

  try {
    return await work()
  } finally {
    const earlier = timings?.get(step)

    timings?.set(step, {
      startsAt: Math.min(startsAt, earlier?.startsAt ?? startsAt),
      endsAt: performance.now(),
      count: (earlier?.count ?? 0) + 1
    })
  }
}

/**
 * Adds a `server-timing` header, which the network tools of every browser show. Only an answer with data gets it. A refusal
 * would otherwise tell whether there is such a project.
 *
 * The header leaves before the answer does. An answer that comes in pieces, such as a review, still reads and sends most of
 * them after that, so its `total` only says when it started.
 */
export function withTimings(answer: () => Promise<Response>): Promise<Response> {
  const timings = new Map<Step, Timing>()
  const startsAt = performance.now()

  return requests.run(timings, async () => {
    const response = await answer()

    if (!response.ok || timings.size === 0) {
      return response
    }

    const steps = Array.from(timings).toSorted(([, a], [, b]) => a.startsAt - b.startsAt)
    const headers = new Headers(response.headers)

    const lines = steps.map(([step, timing]) => {
      const times = timing.count > 1 ? `, ${timing.count} times` : ""
      const start = Math.round(timing.startsAt - startsAt)

      return `${step};dur=${Math.round(timing.endsAt - timing.startsAt)};desc="${step} from ${start} ms${times}"`
    })

    lines.push(`total;dur=${Math.round(performance.now() - startsAt)}`)
    headers.append("server-timing", lines.join(", "))

    return new Response(response.body, { status: response.status, headers })
  })
}
