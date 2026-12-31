import { Button } from "@buildkitgg/shadcn/button"
import { Progress } from "@buildkitgg/shadcn/progress"
import { useEffect, useRef, useState } from "react"
import { upload, type Asset } from "../adapters/upload"
import { stageSourceFiles } from "../application/cloudImports"
import { useOrganization } from "../context"
import type { CloudFile, CloudProvider } from "../domain/cloudMedia"
import { mediaError, mediaTypes } from "../domain/media"

type Options = {
  provider: CloudProvider
  workspaceId: string
  onSaved: (files: CloudFile[]) => void
}

export function useSourceTransfer({ provider, workspaceId, onSaved }: Options) {
  const { change, flush, account } = useOrganization()
  const input = useRef<HTMLInputElement>(null)
  const replacement = useRef<CloudFile | undefined>(undefined)
  const active = useRef<AbortController | null>(null)
  const [issue, fail] = useState("")
  const [progress, report] = useState<{ message: string; percent?: number; saving?: boolean }>()

  useEffect(() => () => active.current?.abort(), [workspaceId, provider])

  function choose(file?: CloudFile, folder = false) {
    if (input.current && !active.current) {
      replacement.current = file
      input.current.multiple = !file
      input.current.webkitdirectory = folder
      input.current.click()
    }
  }

  async function stage(files: File[]) {
    if (!files.length || active.current) {
      return
    }

    const paths = new Set<string>()

    for (const file of files) {
      const issue = mediaError(file.type, file.size, "source")
      const path = file.webkitRelativePath || file.name

      if (file.name.length > 150 || !file.name.trim() || path.length - file.name.length > 251 || paths.has(path)) {
        fail("Choose unique file names up to 150 characters and folders up to 250 characters.")

        return
      }

      paths.add(path)

      if (issue) {
        fail(file.name + " — " + issue)

        return
      }
    }

    const controller = new AbortController()
    const { signal } = controller
    active.current = controller
    fail("")

    try {
      const uploads: Asset[] = []

      for (const file of files) {
        const message = "Adding file " + (uploads.length + 1) + " of " + files.length
        report({ message })

        const asset = await upload(file, workspaceId, account.session, {
          signal,
          onProgress: (transfer) =>
            report({
              message,
              percent: transfer.phase === "uploading" ? transfer.percent : undefined
            })
        })

        signal.throwIfAborted()
        const folder = file.webkitRelativePath.split("/").slice(0, -1).join("/").trim()
        uploads.push({ ...asset, name: file.name.trim(), folder: folder || undefined })
      }

      report({ message: "Saving source files…", saving: true })

      const result = change((w) => {
        const workspace = w.workspaces.find((item) => item.id === workspaceId)

        return workspace && stageSourceFiles(workspace, provider, uploads, replacement.current)
      }, "Updated sandbox files in " + provider)

      if (!result?.files) {
        fail(result?.error ?? "Reopen the workspace and try again.")
      } else if (!(await flush())) {
        fail("Couldn’t save the source files. Try again.")
      } else if (!signal.aborted) {
        onSaved(result.files)
      }
    } catch (error) {
      if (!signal.aborted) {
        fail(error instanceof Error ? error.message : "Couldn’t add these files. Try again.")
      }
    } finally {
      active.current = null
      report(undefined)
    }
  }

  return {
    choose,
    transferring: !!progress,
    controls: (
      <>
        <input
          type="file"
          ref={input}
          multiple
          hidden
          aria-label="Choose sandbox files"
          accept={[...mediaTypes.keys()].join(",")}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ""
            void stage(files)
          }}
        />
        {issue && (
          <p role="alert" className="text-destructive text-sm">
            {issue}
          </p>
        )}
        {progress && (
          <div className="flex items-center gap-3">
            <div className="grow grid gap-2">
              <output className="text-sm">{progress.message}</output>
              {progress.percent !== undefined && <Progress aria-label={progress.message} value={progress.percent} />}
            </div>
            {!progress.saving && (
              <Button size="sm" variant="ghost" onClick={() => active.current?.abort()}>
                Cancel
              </Button>
            )}
          </div>
        )}
      </>
    )
  }
}
