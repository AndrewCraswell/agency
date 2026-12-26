/** How many machines may work on the same task at once. */
const MOST_COPIES = 2

/** How many machines a task may lose before it counts as the reason why they stopped. */
const MOST_LOSSES = 3

/** How much longer than usual a task has to take before another machine tries it too. */
const SLOW_FACTOR = 2
const SLOWEST_START_MS = 1500

/** How many tasks one worker gets at once in a large run, so that a farm of a thousand machines doesn't ask too often. */
const MOST_AT_ONCE = 8

/** How often a free machine looks for a task that another one is slow with. */
export const LOOK_AGAIN_MS = 250

export interface Task {
  id: number
  text: string
}

interface TaskState extends Task {
  /** Who works on it, and since when. */
  takers: Map<string, number>
  losses: number
  isDone: boolean
}

/**
 * Decides which machine does which task. Every machine takes the next one when it is free, so a slow machine simply does
 * fewer. When none are left, a free machine also tries what another one has had for long, and the first answer counts.
 */
export function createTaskQueue(texts: readonly string[], now: () => number = Date.now) {
  const tasks = texts.map((text, id): TaskState => ({ id, text, takers: new Map(), losses: 0, isDone: false }))
  const durations: number[] = []
  let waiting = [...tasks]
  let left = tasks.length
  let nextLookAt = 0

  /** Returns the task that has been worked on for longest, if that is unusually long. */
  function findSlow(machine: string): TaskState | undefined {
    if (now() < nextLookAt) {
      return undefined
    }

    const usual = durations.toSorted((a, b) => a - b)[Math.floor(durations.length / 2)] ?? 0
    const limit = Math.max(usual * SLOW_FACTOR, SLOWEST_START_MS)
    const startOf = ({ takers }: TaskState) => Math.min(...takers.values())
    const open = tasks.filter(({ isDone, takers }) => !isDone && takers.size > 0 && takers.size < MOST_COPIES)
    const slow = open.filter((task) => now() - startOf(task) > limit).toSorted((a, b) => startOf(a) - startOf(b))

    // Hundreds of machines ask at once near the end of a run, and most of them would get the same answer: not yet.
    if (slow.length === 0) {
      nextLookAt = now() + LOOK_AGAIN_MS
    }

    return slow.find(({ takers }) => !takers.has(machine))
  }

  return {
    isFinished: () => left === 0,
    /** Returns the next tasks for a worker of this machine. There are none when others work on all that is left. */
    take(machine: string, workers: number): Task[] {
      const count = Math.min(Math.max(1, Math.floor(waiting.length / (workers * 3))), MOST_AT_ONCE)
      const next = waiting.slice(0, count)
      waiting = waiting.slice(count)
      const slow = next.length === 0 ? findSlow(machine) : undefined
      const taken = slow ? [slow] : next
      taken.forEach(({ takers }) => takers.set(machine, now()))

      return taken.map(({ id, text }) => ({ id, text }))
    },
    /** Returns whether this is the first answer to the task. */
    finish(machine: string, id: number): boolean {
      const task = tasks[id]

      if (!task || task.isDone) {
        return false
      }

      const startedAt = task.takers.get(machine)
      task.isDone = true
      left -= 1
      waiting = waiting.filter((other) => other !== task)

      if (startedAt !== undefined) {
        durations.push(now() - startedAt)
      }

      return true
    },
    /** Makes the tasks of a machine that stopped available again. Returns the one that stops every machine, if any. */
    release(machine: string): Task | null {
      const lost = tasks.filter(({ isDone, takers }) => !isDone && takers.delete(machine))
      lost.forEach((task) => (task.losses += 1))
      waiting = [...lost.filter(({ takers }) => takers.size === 0), ...waiting]

      return lost.find(({ losses }) => losses >= MOST_LOSSES) ?? null
    }
  }
}
