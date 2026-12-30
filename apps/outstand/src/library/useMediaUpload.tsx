import { Button } from "@buildkitgg/shadcn/button"
import { Progress } from "@buildkitgg/shadcn/progress"
import { toast } from "@buildkitgg/shadcn/toast"
import { RotateCcw, X } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import { upload, type Asset, type Transfer } from "../adapters/upload"
import { addMedia, findMedia } from "../application/library"
import { useOrganization } from "../context"
import { InvalidMedia, mediaTypes } from "../domain/media"

type Options = {
  workspaceId: string
  folder?: string
  photosOnly?: boolean
  onSaved: (asset: Asset) => void
}

type Task = { file: File; folder?: string; uploaded?: Asset }

type Status = Transfer | { phase: "saving" } | { phase: "stopped"; message: string; replace?: boolean }

type Job = { task: Task; status: Status }

function describe(status: Status) {
  switch (status.phase) {
    case "resizing":
      return "Resizing image…"
    case "uploading":
      return status.percent === 100 ? "Processing upload…" : "Uploading " + status.percent + "%"
    case "saving":
      return "Saving to library…"
    case "stopped":
      return status.message
  }
}

function UploadStatus({
  job,
  cancel,
  choose,
  retry,
  dismiss
}: {
  job: Job
  cancel: () => void
  choose: () => void
  retry: () => void
  dismiss: () => void
}) {
  const { task, status } = job
  const stopped = status.phase === "stopped"

  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm motion-safe:animate-reveal">
      <div className="grid min-w-0 grow gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3" role={stopped ? "alert" : "status"}>
          <span className="truncate font-medium">{task.file.name}</span>
          <span className="text-muted-foreground">{describe(status)}</span>
        </div>
        {status.phase === "uploading" && <Progress aria-label={"Upload " + task.file.name} value={status.percent} />}
      </div>
      {stopped ? (
        <>
          {status.replace ? (
            <Button variant="outline" size="sm" onClick={choose}>
              Choose file
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={retry}>
              <RotateCcw /> Retry
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" onClick={dismiss} aria-label="Dismiss upload">
            <X />
          </Button>
        </>
      ) : (
        status.phase !== "saving" && (
          <Button variant="ghost" size="sm" onClick={cancel} aria-label="Cancel upload">
            Cancel
          </Button>
        )
      )}
    </div>
  )
}

export function useMediaUpload({ workspaceId, folder, photosOnly, onSaved }: Options) {
  const { account, change, flush, data } = useOrganization()
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  const latest = useRef({ onSaved, media: data.media })
  const [job, setJob] = useState<Job>()
  const busy = !!job && job.status.phase !== "stopped"

  // Applying a photo must preserve edits made to the draft while the transfer ran.
  useLayoutEffect(() => {
    latest.current = { onSaved, media: data.media }
  })

  useLayoutEffect(() => {
    return () => {
      active.current?.abort()
      active.current = null
    }
  }, [workspaceId])

  async function start(task: Task) {
    if (active.current) {
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    active.current = controller

    function progress(status: Status) {
      if (!signal.aborted) {
        setJob({ task, status })
      }
    }

    try {
      if (photosOnly && !task.file.type.startsWith("image/")) {
        throw new InvalidMedia("Choose a JPG, PNG or WebP image.")
      }

      const asset =
        task.uploaded ?? (await upload(task.file, workspaceId, account.session, { signal, onProgress: progress }))

      signal.throwIfAborted()
      const transfer = { ...task, uploaded: asset }
      setJob({ task: transfer, status: { phase: "saving" } })
      const existing = findMedia(latest.current.media, asset)

      const saved =
        existing && !task.uploaded
          ? existing
          : change(
              (w) => addMedia(w, task.folder ? { ...asset, folder: task.folder } : asset),
              existing ? undefined : "Added media"
            )

      if (!(await flush())) {
        if (!signal.aborted) {
          setJob({ task: transfer, status: { phase: "stopped", message: "Couldn’t save to the library. Try again." } })
        }

        return
      }

      signal.throwIfAborted()
      setJob(undefined)
      toast.add({ title: saved.id === asset.id ? "Saved to media library" : "Already in the media library" })
      latest.current.onSaved(saved)
    } catch (error) {
      progress({
        phase: "stopped",
        message: error instanceof Error ? error.message : "Couldn’t upload this file.",
        replace: error instanceof InvalidMedia
      })
    } finally {
      if (active.current === controller) {
        active.current = null
      }
    }
  }

  const choose = () => input.current?.click()

  return {
    busy,
    choose,
    saveFile: (file: File) => start({ file, folder }),
    controls: (
      <>
        <input
          hidden
          type="file"
          ref={input}
          disabled={busy}
          aria-label="Choose media"
          accept={[...mediaTypes.keys()].filter((type) => !photosOnly || type.startsWith("image/")).join(",")}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ""

            if (file) {
              void start({ file, folder })
            }
          }}
        />
        {job && (
          <UploadStatus
            job={job}
            choose={choose}
            retry={() => start(job.task)}
            dismiss={() => setJob(undefined)}
            cancel={() => {
              active.current?.abort()
              active.current = null
              setJob({ task: job.task, status: { phase: "stopped", message: "Upload canceled" } })
            }}
          />
        )}
      </>
    )
  }
}
