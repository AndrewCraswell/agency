import { useEffect, useEffectEvent } from "react"
import { identifyResult, useRecentlyOpened, type OpenedResult } from "../state/recentlyOpened.ts"

/** Remembers what a page shows, so that the search can offer it again. Pass null until the page knows. */
export function useRecordOpened(result: OpenedResult | null) {
  const add = useRecentlyOpened((store) => store.add)
  const id = result && identifyResult(result)

  const record = useEffectEvent(() => {
    if (result) {
      add(result)
    }
  })

  useEffect(() => {
    if (id !== null) {
      record()
    }
  }, [id])
}
