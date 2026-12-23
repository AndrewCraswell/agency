import type { Shot } from "../../../review/model.ts"
import { remainingFeatures } from "../../../review/notImplemented.ts"
import { useGetProjectQuery } from "../api/reviewApi.ts"
import { useNotify } from "./useNotify.tsx"
import { useSetting } from "./useSetting.ts"

const EDITOR_SCHEMES = {
  "VS Code": "vscode",
  "VS Code Insiders": "vscode-insiders",
  "VS Code for the web": null
} as const

export type StoryLocation = Pick<Shot, "file" | "storyId">

/**
 * Opens a story where it lives: in its run's Storybook, or in the code editor on this computer. Leave the run out on
 * pages that show the main branch.
 */
export function useOpenStory(runId?: string) {
  const { data: project } = useGetProjectQuery()
  const [editor] = useSetting("editor")
  const [folder] = useSetting("folder")
  const notify = useNotify()
  const storybook = project?.storybook
  const isSameRun = storybook?.runId === (runId ?? project?.mainRunId)
  const noStorybookReason = storybook ? "The saved Storybook is from another run" : "There’s no saved Storybook"

  return {
    /** Why the Storybook can't be opened, or null when it can. */
    storybookProblem: !project || (storybook && isSameRun) ? null : noStorybookReason,
    openStorybook(storyId?: string) {
      if (!storybook || !isSameRun) {
        notify({ title: noStorybookReason, intent: "info" })
        return
      }

      const page = storyId ? `/?path=/story/${encodeURIComponent(storyId)}` : ""
      window.open(`${storybook.url}${page}`, "_blank", "noopener")
    },
    openEditor(file: string | null) {
      const scheme = EDITOR_SCHEMES[editor]

      if (!scheme) {
        notify({ title: remainingFeatures.editorOnTheWeb, intent: "info" })
        return
      }

      if (!file) {
        notify({ title: "Refracto doesn’t know which file this is in", intent: "info" })
        return
      }

      const path = [folder || project?.folder, file].join("/").replaceAll("\\", "/")
      window.location.assign(`${scheme}://file/${encodeURI(path.replace(/^\//, ""))}`)
      notify({ title: `Opening in ${editor}`, body: path, intent: "info" })
    }
  }
}
