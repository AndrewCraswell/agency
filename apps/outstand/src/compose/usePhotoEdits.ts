import { toast } from "@buildkitgg/shadcn/toast"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { upload, type Asset } from "../adapters/upload"
import { applyPhotoEdits } from "../application/library"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import { frame, type MediaEdits } from "./clipExport"

const initial: MediaEdits = {
  ratio: "4:5 Instagram",
  filter: "Original",
  zoom: 100,
  brightness: 100,
  width: 1080,
  color: "#ffffff",
  overlay: ""
}

type History = { edits: MediaEdits[]; cursor: number }

async function renderPhoto(src: string, settings: MediaEdits) {
  const photo = new window.Image()
  photo.src = src
  await photo.decode()
  const { canvas } = frame(photo, settings)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88))

  if (!blob) {
    throw new Error("Couldn’t export the photo.")
  }

  return new File([blob], "Crop.jpg", { type: blob.type })
}

export function usePhotoEdits(index: number) {
  const { account, draft, edit, data, change, flush } = useOrganization()
  const [histories, update] = useState(new Map<string, History>())
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const ids = [draft.asset, ...(draft.gallery ?? [])]
  const key = ids[index]
  const { edits, cursor } = histories.get(key) ?? { edits: [initial], cursor: 0 }
  const settings = edits[cursor]

  const photos = ids.map((id) =>
    data.media.find((m) => m.workspaceId === draft.workspaceId && m.id === id && !isVideoSource(m.src))
  )

  const current = photos[index]
  const canRedo = cursor < edits.length - 1
  const canUndo = cursor > 0

  useEffect(() => () => active.current?.abort(), [])

  function record(value: MediaEdits, replace = false) {
    const next = [...edits.slice(0, replace && cursor ? cursor : cursor + 1), value].slice(-100)
    update(new Map(histories).set(key, { cursor: next.length - 1, edits: next }))
  }

  function revise(patch: Partial<MediaEdits>, replace = false) {
    if (!busy) {
      record({ ...settings, ...patch }, replace)
    }
  }

  function move(direction: number) {
    const next = cursor + direction

    if (!busy && next >= 0 && next < edits.length) {
      update(new Map(histories).set(key, { cursor: next, edits }))
    }
  }

  const editor = useRef<HTMLElement>(null)

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      !(event.ctrlKey || event.metaKey) ||
      event.target instanceof HTMLTextAreaElement ||
      (event.target instanceof HTMLInputElement && event.target.type !== "range")
    ) {
      return
    }

    const key = event.key.toLowerCase()

    if (key === "z" || key === "y") {
      event.preventDefault()
      move(key === "y" || event.shiftKey ? 1 : -1)
    }
  })

  useEffect(() => {
    const target = editor.current
    const handle = (event: KeyboardEvent) => shortcut(event)
    target?.addEventListener("keydown", handle)

    return () => target?.removeEventListener("keydown", handle)
  }, [])

  const modified = photos.filter((asset) => {
    const history = asset && histories.get(asset.id)

    return history && history.edits[history.cursor] !== initial
  })

  async function apply(all: boolean) {
    if (!current || active.current) {
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    active.current = controller
    setBusy(true)

    try {
      const crops = new Map<string, Asset>()

      for (const asset of all && modified.length ? modified : [current]) {
        if (asset) {
          const history = histories.get(asset.id)
          const file = await renderPhoto(asset.src, history ? history.edits[history.cursor] : initial)
          const crop = await upload(file, draft.workspaceId, account.session, { signal })
          signal.throwIfAborted()
          crops.set(asset.id, crop)
        }
      }

      const next = change((w) => applyPhotoEdits(w, draft, crops), "Saved photo edits")

      if (!next) {
        toast.add({ title: "Each photo in the post must be different." })
      } else if ((await flush()) && !signal.aborted) {
        edit(next)
      }
    } catch (error) {
      if (!signal.aborted) {
        toast.add({ title: error instanceof Error ? error.message : "Couldn’t save the photo. Try again." })
      }
    } finally {
      setBusy(false)
      active.current = null
    }
  }

  return {
    current,
    photos,
    busy,
    settings,
    revise,
    canUndo,
    canRedo,
    editor,
    apply,
    undo: () => move(-1),
    redo: () => move(1),
    reset: () => record(initial)
  }
}
