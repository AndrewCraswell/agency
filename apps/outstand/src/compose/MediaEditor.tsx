import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { toast } from "@buildkitgg/shadcn/toast"
import { Film, Redo2, Save, Undo2 } from "lucide-react"
import { useState } from "react"
import { upload } from "../adapters/upload"
import { saveCrop } from "../application/library"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import { Choice } from "../ui/Choice"
import { clipStyle, frame, type MediaEdits } from "./clipExport"
import { MediaHeader } from "./MediaHeader"
import { MediaOptions, MediaOverlay } from "./MediaOptions"
import { MediaTools } from "./MediaTools"
import { VideoEditor } from "./VideoEditor"

export function MediaEditor({ video }: { video: boolean }) {
  return video ? <VideoEditor /> : <PhotoEditor />
}

const initial: MediaEdits = {
  ratio: "4:5 Instagram",
  filter: "Original",
  zoom: 100,
  brightness: 100,
  width: 1080,
  color: "#ffffff",
  overlay: ""
}

function PhotoEditor() {
  const { account, draft: p, edit, data, change, flush, go } = useOrganization()
  const [index, select] = useState(0)
  const [tool, choose] = useState("AI tools")
  const [edits, update] = useState([initial])
  const [cursor, move] = useState(0)
  const [busy, setBusy] = useState(false)
  const settings = edits[cursor]
  const { width, height, filter } = clipStyle(settings)
  const ids = [p.asset, ...(p.gallery ?? [])]
  const current = data.media.find((m) => m.id === ids[index] && !isVideoSource(m.src))

  function revise(patch: Partial<MediaEdits>) {
    const history = [...edits.slice(0, cursor + 1), { ...settings, ...patch }].slice(-60)
    update(history)
    move(history.length - 1)
  }

  async function apply() {
    if (!current) {
      return
    }

    setBusy(true)

    try {
      const photo = new window.Image()
      photo.src = current.src
      await photo.decode()
      const { canvas } = frame(photo, settings)
      const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88))

      if (!file) {
        throw new Error("Export failed")
      }

      const crop = await upload(new File([file], "Crop.jpg", { type: file.type }), p.workspaceId, account.session)

      const { id } = change((w) => saveCrop(w, current, crop.id, crop.src), "Saved photo crop")

      if (current.id !== id && ids.includes(id)) {
        toast.add({ title: "This crop is already in the post." })

        return
      }

      if (await flush()) {
        const [asset, ...gallery] = ids.with(index, id)
        const variants = { ...p.variants }

        if (index > 0 && variants["alt-" + current.id] !== undefined) {
          variants["alt-" + id] = variants["alt-" + current.id]
        }

        edit({ ...p, asset, gallery, variants })
      }
    } catch {
      toast.add({ title: "Couldn’t save this crop. Try a smaller photo." })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MediaHeader
        tools={
          <Button aria-label="Video preview" variant="outline" size="icon" disabled={busy} onClick={() => go("03.06")}>
            <Film />
          </Button>
        }
      >
        <Button disabled={busy || !current} className="min-[1281px]:w-[184px]" onClick={apply}>
          <Save /> Save changes
        </Button>
      </MediaHeader>
      <main className="grid grid-cols-[102px_minmax(0,1fr)_minmax(290px,25.55%)] min-h-[calc(100svh-77px)]">
        <MediaTools media="Photo" tool={tool} onSelect={choose} />
        <section className="bg-[#f1f1f5] dark:bg-muted pt-[29px] px-[4%] pb-10">
          <div className="flex gap-2.5 items-center h-10">
            <Button variant="outline" size="icon" aria-label="Undo" disabled={!cursor} onClick={() => move(cursor - 1)}>
              <Undo2 />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Redo"
              disabled={cursor === edits.length - 1}
              onClick={() => move(cursor + 1)}
            >
              <Redo2 />
            </Button>
            <div className="grow" />
            <div className="mr-4 [&_select]:bg-background [&_select]:h-10 [&_select]:w-[238px]">
              <Choice
                label="Crop ratio"
                value={settings.ratio}
                options={["4:5 Instagram", "1:1 Square", "9:16 Story"]}
                onChange={(ratio) => revise({ ratio })}
              />
            </div>
          </div>
          <div className="relative mt-[21px] min-[1281px]:mr-5">
            <Badge
              variant="outline"
              className="absolute right-8 -top-1.5 bg-background w-[130px] text-muted-foreground"
            >
              Photo {index + 1} of {ids.length}
            </Badge>
            <div
              className="relative mx-auto max-w-full overflow-hidden bg-muted"
              style={{ aspectRatio: width / height, height: "clamp(340px,calc(100svh - 380px),650px)" }}
            >
              {current ? (
                <img
                  src={current.src}
                  alt={current.alt}
                  className="size-full object-cover"
                  style={{ filter, transform: "scale(" + settings.zoom / 100 + ")" }}
                />
              ) : (
                <p>Choose a photo from the library.</p>
              )}
              <MediaOverlay settings={settings} />
            </div>
          </div>
          <div className="flex gap-2.5 min-[1281px]:mr-5 mt-12 justify-center flex-wrap">
            {ids.map((id, i) => {
              const m = data.media.find((v) => v.id === id && !isVideoSource(v.src))

              return (
                m && (
                  <Button
                    variant="ghost"
                    key={id}
                    disabled={busy}
                    aria-pressed={index === i}
                    aria-label={"Photo " + (i + 1)}
                    className="p-0 size-[92px] overflow-hidden aria-pressed:ring-1 aria-pressed:ring-offset-2 aria-pressed:ring-primary"
                    onClick={() => {
                      select(i)
                      move(0)
                      update([initial])
                    }}
                  >
                    <img src={m.src} alt={m.alt} className="size-full object-cover" />
                  </Button>
                )
              )
            })}
          </div>
        </section>
        <aside className="px-[25px] pt-[30px] pb-[58px] flex flex-col gap-6">
          <h2 className="sr-only">Adjustments</h2>
          <MediaOptions media="Photo" tool={tool} settings={settings} onChange={revise} />
          <div className="mt-auto grid gap-5">
            <Button variant="outline" onClick={() => revise(initial)}>
              Reset edits
            </Button>
            <Button disabled={busy || !current} onClick={apply}>
              Apply to this photo
            </Button>
          </div>
        </aside>
      </main>
    </>
  )
}
