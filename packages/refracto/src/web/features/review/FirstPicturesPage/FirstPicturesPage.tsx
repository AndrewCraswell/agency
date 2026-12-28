import { useDocumentTitle } from "@mantine/hooks"
import { Navigate, useParams } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetProjectQuery, useGetReviewAccessQuery, useGetRunQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { FirstPictures } from "./components/FirstPictures.tsx"
import { FirstPicturesHeader } from "./components/FirstPicturesHeader.tsx"
import { FirstPicturesSkeleton } from "./components/FirstPicturesSkeleton.tsx"
import { showsFirstPictures } from "./FirstPicturesPage.utils.ts"

/** Everything that a new project looks like, to approve at once. Every later run is compared with it. */
export function FirstPicturesPage() {
  const { runId = "" } = useParams({ strict: false })
  const { currentData: run, error, isFetching, refetch } = useGetRunQuery(runId)
  const { data: project } = useGetProjectQuery()
  const access = useGetReviewAccessQuery()
  useDocumentTitle(`First pictures${project ? ` of ${project.name}` : ""} - Refracto`)

  if (error && !run && !describeError(error).isMissing) {
    return <LoadError subject="This run" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  // The run's own page says the rest: that it is gone, that it has its answer, or what is left to decide.
  if (error || (run && !showsFirstPictures(run))) {
    return <Navigate replace to="/runs/$runId" params={{ runId }} />
  }

  if (!run || !project || access.isLoading) {
    return <FirstPicturesSkeleton />
  }

  return (
    <>
      <FirstPicturesHeader name={project.name} access={access.data} />
      <FirstPictures run={run} access={access.data} />
    </>
  )
}
