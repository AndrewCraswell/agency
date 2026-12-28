import { useGetRunQuery } from "../../shared/api/reviewApi.ts"

const PROGRESS_REFRESH_MS = 3000

/** Loads a run, and asks again for as long as it takes pictures or its Storybook is still uploading. */
export function useRun(runId: string) {
  const query = useGetRunQuery(runId)
  const { currentData: run } = query
  const isBusy = run?.outcome === "capturing" || run?.storybook.state === "uploading"
  useGetRunQuery(runId, { pollingInterval: isBusy ? PROGRESS_REFRESH_MS : 0, skip: !isBusy })

  return query
}
