import { skipToken } from "@reduxjs/toolkit/query/react"
import type { RunStorybook, Shot } from "../../../review/model.ts"
import { remainingFeatures } from "../../../review/notImplemented.ts"
import { useGetProjectQuery, useGetOverviewQuery } from "../api/reviewApi.ts"
import { useNotify } from "./useNotify.tsx"
import { useSetting } from "./useSetting.ts"

const EDITOR_SCHEMES = {
  "VS Code": "vscode",
  "VS Code Insiders": "vscode-insiders",
  "VS Code for the web": null
} as const

const STORYBOOK_PROBLEMS: Readonly<Record<Exclude<RunStorybook["state"], "ready">, string>> = {
  missing: "There’s no saved Storybook",
  replaced: "The saved Storybook is from another run",
  uploading: "Uploading"
}

export type StoryLocation = Pick<Shot, "file" | "storyId">

/**
 * Opens a story where it lives: in its run's Storybook, or in the code editor on this computer. Leave the run out on
 * pages that show the main branch.
 */
export function useOpenStory(runId?: string) {
  const { data: project } = useGetProjectQuery()
  const { currentData: run } = useGetOverviewQuery(runId ?? skipToken)
  const [editor] = useSetting("editor")
  const [folder] = useSetting("folder")
  const notify = useNotify()
  const storybook = runId ? run?.storybook : project?.storybook

  return {
    /** Why the Storybook can't be opened, or null when it can. */
    storybookProblem: !storybook || storybook.state === "ready" ? null : STORYBOOK_PROBLEMS[storybook.state],
    openStorybook(this: void, storyId?: string) {
      if (!storybook) {
        return
      }

      if (storybook.state !== "ready") {
        notify({ title: STORYBOOK_PROBLEMS[storybook.state], intent: "info" })

        return
      }

      const page = storyId ? `?path=/story/${encodeURIComponent(storyId)}` : ""
      window.open(`${storybook.url}/${page}`, "_blank", "noopener")
    },
    openEditor(this: void, file: string | null, line?: number | null) {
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
      const place = `${encodeURI(path.replace(/^\//, ""))}${line ? `:${line}` : ""}`
      window.location.assign(`${scheme}://file/${place}`)
      notify({ title: `Opening in ${editor}`, body: path, intent: "info" })
    }
  }
}
