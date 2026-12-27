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
export function createTraceLog() {
  const externalFiles = createExternalFileLog()
  const files = createSets()
  const externalHosts = createSets()
  const unreachableHosts = createSets()

  return {
    addFile: files.add,
    addUnreachableHost: unreachableHosts.add,
    addExternalRequest(key: string, host: string): (answers: ReceivedAnswers) => void {
      externalHosts.add(key, host)

      return externalFiles.addRequest(key)
    },
    read(key: string): StoryTrace {
      return {
        files: files.read(key),
        externalHosts: externalHosts.read(key),
        unreachableHosts: unreachableHosts.read(key),
        externalAnswers: externalFiles.answersTo(key)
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
    read: (key: string): string[] => [...(sets.get(key) ?? [])]
  }
}
