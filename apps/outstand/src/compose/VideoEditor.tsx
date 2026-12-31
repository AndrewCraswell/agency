import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Slider } from "@buildkitgg/shadcn/slider"
import { toast } from "@buildkitgg/shadcn/toast"
import { Play, Pause, Undo2, Redo2, Scissors, Split, Image, Volume2, VolumeX, Download, FolderOpen } from "lucide-react"
import { useRef, useState, useEffect } from "react"
import { upload } from "../adapters/upload"
import { addMedia } from "../application/library"
import { useOrganization } from "../context"
import { videoLimit } from "../domain/media"
import { videoSource } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { clipStyle, saveCover, exportClip, type ClipEdits } from "./clipExport"
import { ClipTimeline, clipTime } from "./ClipTimeline"
import { MediaHeader } from "./MediaHeader"
import { MediaOptions, MediaOverlay } from "./MediaOptions"
import { MediaTools } from "./MediaTools"

const defaults: ClipEdits = {
  ratio: "9:16 Story",
  zoom: 100,
  brightness: 100,
  filter: "Original",
  overlay: "",
  color: "#ffffff",
  width: 1080,
  range: [0, 0],
  muted: false
}

const ratios = ["9:16 Story", "4:5 Instagram", "1:1 Square"]

export function VideoEditor() {
  const { draft: p, edit, data, account, change: commit, flush } = useOrganization()
  const [local, load] = useState("")
  const src = local || videoSource(p)
  const [duration, setDuration] = useState(0)
  const [time, show] = useState(0)
  const [playing, play] = useState(false)
  const [tool, choose] = useState("Quick edits")
  const [edits, update] = useState([defaults])
  const [index, select] = useState(0)
  const [exporting, record] = useState(false)
  const [output, finish] = useState<{ settings: ClipEdits; blob: Blob }>()
  const [attaching, attach] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const player = useRef<HTMLVideoElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const settings = edits[index]
  const rendered = settings === output?.settings ? output.blob : undefined
  const { filter, height, width } = clipStyle(settings)
  const { range } = settings
  const poster = data.media.find((m) => m.id === p.asset)
  const ready = duration > 0
  const playLabel = playing ? "Pause" : "Play"
  const assetBase = local || !src.startsWith("/art/") ? "" : src.slice(0, -5)

  // A cached clip can finish loading while React prepares a suspended page.
  // Start the load after the metadata and error handlers are mounted.
  useEffect(() => {
    const video = player.current

    if (video && src && video.getAttribute("src") !== src) {
      video.src = src
    }
  }, [src])

  useEffect(
    () => () => {
      if (local) {
        URL.revokeObjectURL(local)
      }

      abort.current?.abort()
    },
    [local]
  )

  function change(next: Partial<ClipEdits>) {
    const history = [...edits.slice(0, index + 1), { ...settings, ...next }].slice(-60)
    update(history)
    select(history.length - 1)
  }

  function seek(t: number) {
    if (player.current && ready) {
      player.current.currentTime = Math.max(0, Math.min(duration, t))
      show(player.current.currentTime)
    }
  }

  function toggle() {
    const video = player.current

    if (!video || !ready) {
      file.current?.click()

      return
    }

    if (playing) {
      video.pause()

      return
    }

    if (video.currentTime < range[0] || video.currentTime >= range[1] - 0.01) {
      seek(range[0])
    }

    video.play().catch(() => toast.add({ title: "Couldn’t play this clip." }))
  }

  async function save() {
    if (exporting || !ready) {
      return
    }

    player.current?.pause()
    const controller = new AbortController()
    abort.current = controller
    record(true)

    try {
      const blob = await exportClip(src, settings, controller.signal)
      finish({ settings, blob })
      toast.add({ title: "Video downloaded" })
    } catch {
      if (!controller.signal.aborted) {
        toast.add({ title: "Couldn’t export this clip. Try a browser with WebM recording support." })
      }
    } finally {
      record(false)
    }
  }

  async function attachClip() {
    if (!rendered || attaching) {
      return
    }

    attach(true)

    try {
      const name = (p.title.trim() || "Video").slice(0, 116) + " edit.webm"

      const asset = await upload(new File([rendered], name, { type: rendered.type }), p.workspaceId, account.session, {
        signal: abort.current?.signal
      })

      if (abort.current?.signal.aborted) {
        return
      }

      const saved = commit((w) => addMedia(w, { ...asset, alt: p.alt }), "Saved edited video")

      if ((await flush()) && !abort.current?.signal.aborted) {
        edit({
          ...p,
          video: true,
          asset: saved.id,
          gallery: undefined,
          instagramCrops: undefined,
          variants: { ...p.variants, videoSrc: asset.src }
        })
      }
    } catch {
      if (!abort.current?.signal.aborted) {
        toast.add({ title: "Couldn’t save the video. Try again." })
      }
    } finally {
      attach(false)
    }
  }

  function readDuration(video: HTMLVideoElement) {
    const length = video.duration

    if (Number.isFinite(length) && length > 0) {
      setDuration(length)
      update([{ ...defaults, range: [0, length] }])
      select(0)
    } else {
      toast.add({ title: "This video has no readable duration." })
    }
  }

  function trim(next: number[]) {
    if (next[1] - next[0] < 0.05) {
      return
    }

    player.current?.pause()
    change({ range: next })
    seek(next[0] !== range[0] ? next[0] : next[1])
  }

  return (
    <>
      <MediaHeader
        tools={
          <>
            <Input
              ref={file}
              className="hidden"
              aria-label="Preview a local video"
              type="file"
              accept="video/*"
              onChange={(e) => {
                const clip = e.target.files?.[0]

                if (clip) {
                  setDuration(0)
                  show(0)
                  play(false)
                  load(URL.createObjectURL(clip))
                  update([defaults])
                  select(0)
                }

                e.target.value = ""
              }}
            />
            <Button
              disabled={exporting || attaching}
              variant="outline"
              size="icon"
              aria-label="Open local video"
              title="Open local video"
              onClick={() => file.current?.click()}
            >
              <FolderOpen />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Photo editor"
              title="Photo editor"
              disabled={exporting || attaching || poster?.src === src}
              onClick={() => edit(p, "03.05")}
            >
              <Image />
            </Button>
          </>
        }
      >
        <Button className="min-[1281px]:w-[184px]" disabled={!ready || exporting || attaching} onClick={save}>
          <Download />
          {exporting ? "Exporting…" : "Save video"}
        </Button>
      </MediaHeader>
      <main className="grid grid-cols-[102px_minmax(0,1fr)_minmax(290px,25.55%)] min-h-[calc(100svh-77px)]">
        <MediaTools media="Video" tool={tool} onSelect={choose} />
        <section className="bg-[#f1f1f5] dark:bg-muted pt-[29px] px-[4%]">
          <div className="flex items-center gap-2.5 h-10">
            <Button variant="outline" size="icon" aria-label="Undo" disabled={!index} onClick={() => select(index - 1)}>
              <Undo2 />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Redo"
              disabled={index === edits.length - 1}
              onClick={() => select(index + 1)}
            >
              <Redo2 />
            </Button>
            <div className="grow" />
            <div className="mr-4 [&_select]:bg-background [&_select]:h-10 [&_select]:w-[238px]">
              <Choice
                label="Crop ratio"
                value={settings.ratio}
                options={ratios}
                onChange={(ratio) => change({ ratio })}
              />
            </div>
          </div>
          <div
            className="mt-[21px] relative left-[7px] overflow-hidden bg-muted mx-auto flex items-center justify-center max-w-full"
            style={{ height: "clamp(340px,calc(100svh - 444px),650px)", aspectRatio: width / height }}
          >
            <video
              key={src}
              ref={player}
              poster={local || poster?.src === src ? undefined : poster?.src}
              aria-label={p.title}
              playsInline
              muted={settings.muted}
              className="absolute inset-0 size-full object-cover"
              style={{ transform: "scale(" + settings.zoom / 100 + ")", filter }}
              onLoadedMetadata={(e) => {
                const video = e.currentTarget

                // WebM from MediaRecorder omits duration. Seek to the last available frame before trimming.
                if (video.duration === Infinity) {
                  video.addEventListener(
                    "seeked",
                    () => {
                      readDuration(video)
                      video.currentTime = 0
                    },
                    { once: true }
                  )
                  video.currentTime = Number.MAX_SAFE_INTEGER

                  return
                }

                readDuration(video)
              }}
              onPlay={() => play(true)}
              onPause={() => play(false)}
              onError={() => {
                setDuration(0)
                toast.add({ title: "Choose a video your browser can play." })
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget

                if (!v.paused && v.currentTime >= range[1]) {
                  v.pause()
                  v.currentTime = range[1]
                }

                show(v.currentTime)
              }}
            >
              <track kind="captions" label="English" srcLang="en" src={assetBase ? assetBase + ".vtt" : undefined} />
            </video>
            <MediaOverlay settings={settings} />
            <Button
              aria-label={ready ? playLabel : "Choose a local video"}
              variant="outline"
              className="relative size-[62px] text-primary"
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
          </div>
          <div className="flex gap-3.5 items-center mt-9 mb-5 text-sm font-medium">
            <span className="tabular-nums min-[1281px]:w-[148px]">
              {clipTime(time)} / {clipTime(duration)}
            </span>
            <Button
              disabled={!ready}
              variant="outline"
              className="min-[1281px]:w-[120px]"
              onClick={() => choose("Trim")}
            >
              <Scissors />
              Trim
            </Button>
            <Button
              disabled={!ready}
              variant="outline"
              className="min-[1281px]:w-[124px]"
              onClick={() => {
                player.current?.pause()
                choose("Split")
              }}
            >
              <Split />
              Split
            </Button>
            <Button
              disabled={!ready}
              variant="outline"
              className="min-[1281px]:w-[154px]"
              onClick={() => choose("Set cover")}
            >
              <Image />
              Set cover
            </Button>
            <div className="grow" />
            <Button
              disabled={!ready}
              variant="outline"
              className="min-[1281px]:w-[147px] mr-5"
              aria-pressed={!settings.muted}
              onClick={() => change({ muted: !settings.muted })}
            >
              {settings.muted ? <VolumeX /> : <Volume2 />}Audio
            </Button>
          </div>
          <ClipTimeline
            assetBase={assetBase}
            key={src}
            src={src}
            duration={duration}
            time={time}
            range={range}
            seek={seek}
          />
        </section>
        <aside data-motion="panel" key={tool} className="px-[25px] pt-[30px] pb-[58px] flex flex-col gap-6">
          {rendered &&
            !exporting &&
            (rendered.size > videoLimit ? (
              <output>Video downloaded. Trim it to 25 MB or less to add it to the post.</output>
            ) : (
              <Button onClick={attachClip} disabled={attaching}>
                {attaching ? "Saving video…" : "Use edited video in post"}
              </Button>
            ))}
          {tool === "Trim" &&
            ["Trim start", "Trim end"].map((label, i) => (
              <Label className="grid gap-4" key={label}>
                {label} {range[i].toFixed(1)}s
                <Slider
                  min={0}
                  max={duration}
                  step={0.1}
                  value={[range[i]]}
                  onValueChange={(v) => trim(range.with(i, Array.isArray(v) ? v[0] : v))}
                />
              </Label>
            ))}
          {tool === "Split" && (
            <>
              <p>Move the playhead and choose which part to keep.</p>
              <Button disabled={time - range[0] < 0.05 || time >= range[1]} onClick={() => trim([range[0], time])}>
                Keep before {clipTime(time)}
              </Button>
              <Button disabled={range[1] - time < 0.05 || time <= range[0]} onClick={() => trim([time, range[1]])}>
                Keep after {clipTime(time)}
              </Button>
            </>
          )}
          {tool === "Set cover" && (
            <>
              <p>Move the playhead to the frame you want. Save it as a separate cover image.</p>
              <Button
                onClick={() => {
                  if (player.current) {
                    void saveCover(player.current, settings).catch(() =>
                      toast.add({ title: "Couldn’t save this frame." })
                    )
                  }
                }}
              >
                Download cover
              </Button>
            </>
          )}
          <MediaOptions media="Video" tool={tool} settings={settings} onChange={change} />
          <div className="mt-auto grid gap-5">
            <Button
              variant="outline"
              onClick={() => {
                change({ ...defaults, range: [0, duration] })
                seek(0)
              }}
            >
              Reset edits
            </Button>
            {exporting ? (
              <Button variant="outline" onClick={() => abort.current?.abort()}>
                Cancel export
              </Button>
            ) : (
              <Button disabled={!ready} onClick={toggle}>
                {playing ? "Pause preview" : "Preview edits"}
              </Button>
            )}
          </div>
        </aside>
      </main>
    </>
  )
}
