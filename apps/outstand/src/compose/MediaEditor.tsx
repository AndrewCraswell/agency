import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Film, Redo2, Save, Undo2 } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import type { Asset } from "../adapters/upload"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import { clipStyle, frame, type MediaEdits } from "./clipExport"
import { MediaHeader } from "./MediaHeader"
import { MediaOptions } from "./MediaOptions"
import { MediaTools } from "./MediaTools"
import { usePhotoEdits } from "./usePhotoEdits"
import { VideoEditor } from "./VideoEditor"

export function MediaEditor({ video }: { video: boolean }) {
  return video ? <VideoEditor /> : <PhotoEditor />
}

function PhotoPreview({ photo, settings }: { photo: Asset; settings: MediaEdits }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [loaded, load] = useState<HTMLImageElement>()
  const [failed, fail] = useState(false)

  useLayoutEffect(() => {
    if (loaded && canvas.current) {
      frame(loaded, settings, canvas.current)
    }
  }, [loaded, settings])

  if (failed) {
    return <p role="alert">Couldn’t load this photo. Choose another photo.</p>
  }

  return (
    <>
      <img
        className="sr-only"
        src={photo.src}
        alt={photo.alt || photo.name}
        onLoad={(e) => load(e.currentTarget)}
        onError={() => fail(true)}
      />
      {!loaded && (
        <output className="absolute inset-0 grid place-items-center motion-safe:animate-pulse">Loading photo…</output>
      )}
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
    </>
  )
}

function PhotoEditor() {
  const { go } = useOrganization()
  const [index, select] = useState(0)
  const [tool, choose] = useState("Quick edits")

  const { current, photos, busy, settings, revise, canUndo, canRedo, undo, redo, reset, editor, apply } =
    usePhotoEdits(index)

  const { width, height } = clipStyle(settings)

  return (
    <>
      <MediaHeader
        tools={
          <Button aria-label="Video preview" variant="outline" size="icon" disabled={busy} onClick={() => go("03.06")}>
            <Film />
          </Button>
        }
      >
        <Button disabled={busy || !current} className="min-[1281px]:w-[184px]" onClick={() => apply(true)}>
          <Save /> {busy ? "Saving…" : "Save changes"}
        </Button>
      </MediaHeader>
      <main
        aria-busy={busy}
        ref={editor}
        className="grid grid-cols-1 md:grid-cols-[102px_minmax(0,1fr)_minmax(290px,25.55%)] min-h-[calc(100svh-77px)]"
      >
        <MediaTools media="Photo" tool={tool} onSelect={choose} />
        <section className="min-w-0 bg-[#f1f1f5] dark:bg-muted pt-[29px] px-[4%] pb-10">
          <div className="flex gap-2.5 items-center h-10">
            <Button
              variant="outline"
              size="icon"
              aria-label="Undo"
              aria-keyshortcuts="Control+Z Meta+Z"
              disabled={busy || !canUndo}
              onClick={undo}
            >
              <Undo2 />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Redo"
              aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
              disabled={busy || !canRedo}
              onClick={redo}
            >
              <Redo2 />
            </Button>
            <div className="grow" />
            <div className="min-w-0 sm:mr-4 [&_select]:bg-background [&_select]:h-10 sm:[&_select]:w-[238px]">
              <Choice
                label="Crop ratio"
                value={settings.ratio}
                options={[
                  "4:5 Instagram",
                  "1:1 Square",
                  "9:16 Story",
                  "16:9 Landscape",
                  "3:2 Landscape",
                  "2:3 Portrait"
                ]}
                onChange={(ratio) => revise({ ratio })}
              />
            </div>
          </div>
          <div className="relative mt-[21px] min-[1281px]:mr-5">
            <Badge
              variant="outline"
              className="absolute z-10 right-3 -top-1.5 bg-background w-[130px] h-7 text-muted-foreground"
            >
              Photo {index + 1} of {photos.length}
            </Badge>
            <div
              className="relative mx-auto max-w-full overflow-hidden bg-muted"
              style={{
                aspectRatio: width / height,
                width: "min(100%, calc(clamp(340px, 100svh - 380px, 650px) * " + width / height + "))"
              }}
            >
              {current ? (
                <PhotoPreview key={current.id} photo={current} settings={settings} />
              ) : (
                <p>Choose a photo from the library.</p>
              )}
            </div>
          </div>
          <div className="flex gap-2.5 min-[1281px]:mr-5 mt-6 lg:mt-12 justify-center flex-wrap">
            {photos.map(
              (photo, i) =>
                photo && (
                  <Button
                    variant="ghost"
                    key={photo.id}
                    disabled={busy}
                    aria-pressed={index === i}
                    aria-label={"Photo " + (i + 1)}
                    className="p-0 size-16 lg:size-[92px] overflow-hidden aria-pressed:ring-1 aria-pressed:ring-offset-2 aria-pressed:ring-primary"
                    onClick={() => select(i)}
                  >
                    <img src={photo.src} alt={photo.alt} className="size-full object-cover" />
                  </Button>
                )
            )}
          </div>
        </section>
        <aside
          data-motion="panel"
          key={tool}
          inert={busy}
          className="px-[25px] pt-[30px] pb-[58px] flex flex-col gap-6"
        >
          <h2 className="sr-only">Adjustments</h2>
          <MediaOptions media="Photo" tool={tool} settings={settings} onChange={revise} />
          <div className="mt-auto grid gap-5">
            <Button variant="outline" onClick={reset}>
              Reset edits
            </Button>
            <Button disabled={busy || !current} onClick={() => apply(false)}>
              Apply to this photo
            </Button>
          </div>
        </aside>
      </main>
    </>
  )
}
