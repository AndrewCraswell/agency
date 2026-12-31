import { createExternalFileLog, type ExternalAnswers, type ReceivedAnswers } from "./externalFiles.ts"

/** What one story loaded. It decides whether a later run can leave the story out. */
export interface StoryTrace {
  /** The paths of the Storybook's files that it asked for. */
  files: readonly string[]
  externalHosts: readonly string[]
  unreachableHosts: readonly string[]
  /** What other hosts sent to it, by name. Null when nobody can tell whether they would send the same again. */
  externalAnswers: ExternalAnswers | null
}

/** Notes what each story loads while it is captured. */
export function createTraceLog(onTrace?: (key: string, trace: StoryTrace) => void) {
  const externalFiles = createExternalFileLog()
  const files = createSets()
  const externalHosts = createSets()
  const unreachableHosts = createSets()

  const waiting = new Set<string>()
  const ready = new Set<string>()

  function read(key: string): StoryTrace {
    return {
      files: files.read(key),
      externalHosts: externalHosts.read(key),
      unreachableHosts: unreachableHosts.read(key),
      externalAnswers: externalFiles.answersTo(key)
    }
  }

  function release(key: string) {
    if (onTrace) {
      onTrace(key, read(key))
    }

    files.forget(key)
    externalHosts.forget(key)
    unreachableHosts.forget(key)
    externalFiles.forget(key)
    waiting.delete(key)
  }

  return {
    read,
    /** After the page moves on, only answers to outstanding requests can still change this trace. */
    finish(key: string) {
      for (const earlier of ready) {
        release(earlier)
      }

      ready.clear()

      if (onTrace && externalFiles.pending(key)) {
        waiting.add(key)
      } else {
        release(key)
      }
    },
    flush() {
      for (const key of waiting) {
        release(key)
      }
    },
    addFile: files.add,
    addUnreachableHost: unreachableHosts.add,
    addExternalRequest(key: string, host: string): (answers: ReceivedAnswers) => void {
      externalHosts.add(key, host)

      const receive = externalFiles.addRequest(key)

      return (answers) => {
        receive(answers)

        if (waiting.has(key) && !externalFiles.pending(key)) {
          ready.add(key)
        }
      }
    }
  }
}

export type TraceLog = ReturnType<typeof createTraceLog>

function createSets() {
  const sets = new Map<string, Set<string>>()

  return {
    add(this: void, key: string, value: string) {
      sets.set(key, (sets.get(key) ?? new Set()).add(value))
    },
    forget: (key: string) => sets.delete(key),
    read: (key: string): string[] => [...(sets.get(key) ?? [])]
  }
}
