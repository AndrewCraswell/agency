import { useEffect } from "react"

export interface OpenFirstPicturesProps {
  projectId: string
  runId: string
}

/** Opens the pictures as soon as they are there. The way back then leads to the projects, not to this page. */
export function OpenFirstPictures({ projectId, runId }: OpenFirstPicturesProps) {
  useEffect(() => {
    // Loads the app again, because it is only ever open for one project.
    location.replace(`/projects/${projectId}/runs/${runId}/first-pictures`)
  }, [projectId, runId])

  return null
}
