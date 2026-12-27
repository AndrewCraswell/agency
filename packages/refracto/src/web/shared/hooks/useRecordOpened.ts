import { useEffect, useEffectEvent } from "react"
import { identifyResult, useRecentlyOpened, type OpenedResult } from "../state/recentlyOpened.ts"
import { useProjectKey } from "./useProjectKey.ts"

/** Remembers what a page shows, so that the search can offer it again. Pass null until the page knows. */
export function useRecordOpened(result: OpenedResult | null) {
  const add = useRecentlyOpened((store) => store.add)
  const projectKey = useProjectKey()
  const id = result && identifyResult(result)

  const record = useEffectEvent((project: string) => {
    if (result) {
      add(project, result)
    }
  })

  useEffect(() => {
    if (id !== null && projectKey !== undefined) {
      record(projectKey)
    }
  }, [id, projectKey])
}
