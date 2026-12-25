import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardHeader, CardFooter } from "@buildkitgg/shadcn/card"
import { Label } from "@buildkitgg/shadcn/label"
import { Slider } from "@buildkitgg/shadcn/slider"
import { Check, ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut, Crop } from "lucide-react"
import { useState, useRef } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { channelPost } from "../domain/posts"
import { Face } from "../ui/Face"

type Framing = NonNullable<Post["instagramCrops"]>[string]

const center = { x: 50, y: 50, zoom: 100 }

export function InstagramPhoto({ post, asset, frame }: { post: Post; asset: string; frame: Framing }) {
  const { data } = useOrganization()
  const photo = data.media.find((m) => m.id === asset && m.workspaceId === post.workspaceId)
  const position = frame.x + "% " + frame.y + "%"
  const alt = asset === post.asset ? post.alt : post.variants["alt-" + asset]

  return (
    photo && (
      <div className="h-full aspect-[4/5] mx-auto overflow-hidden">
        <img
          alt={alt ?? photo.alt}
          draggable={false}
          src={photo.src}
          className="size-full object-cover"
          style={{ objectPosition: position, transformOrigin: position, transform: "scale(" + frame.zoom / 100 + ")" }}
        />
      </div>
    )
  )
}

type InstagramCropProps = { slide: number; select: (n: number) => void }

export function InstagramCrop({ slide, select }: InstagramCropProps) {
  const { draft, setDraft, nameOf, data } = useOrganization()
  const post = channelPost(draft, "Instagram")

  const ids = [post.asset, ...(post.gallery ?? [])]
  const index = Math.min(slide, ids.length - 1)
  const asset = ids[index]
  const media = data.media.find((m) => m.id === asset && m.workspaceId === post.workspaceId)

  return (
    <div className="max-w-[507px] mx-auto mt-7">
      {media && (
        <FrameEditor
          key={asset}
          name={nameOf(post.workspaceId)}
          location={
            post.variants.instagramLocation ??
            post.variants.location ??
            data.workspaces.find((c) => c.id === post.workspaceId)?.location
          }
          index={index}
          count={ids.length}
          post={post}
          asset={asset}
          src={media.src}
          apply={(frame) => setDraft({ ...draft, instagramCrops: { ...draft.instagramCrops, [asset]: frame } })}
          previous={index > 0 ? () => select(index - 1) : undefined}
          next={index + 1 < ids.length ? () => select(index + 1) : undefined}
        />
      )}
    </div>
  )
}

function FrameEditor({
  name,
  location,
  index,
  count,
  post,
  asset,
  src,
  apply,
  previous,
  next
}: {
  name: string
  location?: string
  index: number
  count: number
  post: Post
  asset: string
  src: string
  apply: (frame: Framing) => void
  previous?: () => void
  next?: () => void
}) {
  const saved = post.instagramCrops?.[asset]
  const [frame, update] = useState(saved ?? center)
  const drag = useRef<{ x: number; y: number; start: Framing } | null>(null)

  function pan(x: number, y: number) {
    update({ ...frame, x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) })
  }

  return (
    <>
      <Card className="p-0 gap-0">
        <CardHeader className="flex items-center px-4 gap-3 min-h-[65px]">
          <Face name={name} large />
          <div className="grow">
            <b className="block">{name}</b>
            <small>{location}</small>
          </div>
          <Badge variant="outline" className="w-16 bg-muted">
            {index + 1} of {count}
          </Badge>
        </CardHeader>
        <div className="relative w-full aspect-[507/470] overflow-hidden bg-black">
          <img className="absolute size-full object-cover opacity-30" src={src} alt="" draggable={false} />
          <div className="mx-auto relative h-full aspect-[4/5]">
            <InstagramPhoto post={post} asset={asset} frame={frame} />
            <Button
              aria-label="Position photo with arrow keys"
              variant="ghost"
              className="absolute inset-0 grid grid-cols-3 grid-rows-3 p-0 gap-0 size-full cursor-move touch-none rounded-none hover:bg-transparent dark:hover:bg-transparent"
              onKeyDown={(e) => {
                const dx = Number(e.key === "ArrowLeft") - Number(e.key === "ArrowRight")
                const dy = Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown")

                if (dx || dy) {
                  e.preventDefault()
                  pan(frame.x + dx * 5, frame.y + dy * 5)
                }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY, start: frame }
              }}
              onPointerMove={(e) => {
                const point = drag.current

                if (point && e.currentTarget.hasPointerCapture(e.pointerId)) {
                  pan(
                    point.start.x + ((point.x - e.clientX) * 100) / e.currentTarget.clientWidth,
                    point.start.y + ((point.y - e.clientY) * 100) / e.currentTarget.clientHeight
                  )
                }
              }}
              onLostPointerCapture={() => {
                drag.current = null
              }}
            >
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className="border border-white/35 size-full pointer-events-none" />
              ))}
            </Button>
            <Badge className="absolute bg-black/60 text-white left-4 top-4 pointer-events-none">4:5</Badge>
          </div>
          {previous && (
            <Button
              aria-label="Previous photo"
              variant="outline"
              size="icon-sm"
              className="absolute left-4 top-1/2 -translate-y-1/2"
              onClick={previous}
            >
              <ChevronLeft />
            </Button>
          )}
          {next && (
            <Button
              aria-label="Next photo"
              variant="outline"
              size="icon-sm"
              className="absolute right-4 top-1/2 -translate-y-1/2"
              onClick={next}
            >
              <ChevronRight />
            </Button>
          )}
        </div>
        <CardFooter className="flex h-20 px-5 items-center gap-4">
          <ZoomOut className="shrink-0" size={16} />
          <Label className="grow">
            <span className="sr-only">Crop zoom</span>
            <Slider
              min={100}
              max={220}
              value={[frame.zoom]}
              onValueChange={(v) => update({ ...frame, zoom: Array.isArray(v) ? v[0] : v })}
            />
          </Label>
          <ZoomIn className="shrink-0" size={16} />
          <Button variant="outline" className="min-[1281px]:w-[137px]" onClick={() => update({ ...center })}>
            <RotateCcw />
            Reset crop
          </Button>
        </CardFooter>
      </Card>
      <div className="flex flex-wrap items-center gap-3 p-4 mt-5 min-h-[92px] rounded-xl bg-amber-100/75 text-amber-900 dark:bg-amber-950 dark:text-amber-50">
        <Crop size={18} />
        <p className="grow" aria-live="polite">
          <b className="block font-medium mb-1">
            {saved === frame ? "Crop applied to Instagram." : "Slide " + (index + 1) + " will be cropped"}
          </b>
          <span className="text-[13px]">Drag the photo to adjust what’s visible.</span>
        </p>
        <Button className="min-[1281px]:w-[151px]" onClick={() => apply(frame)} disabled={saved === frame}>
          <Check />
          Apply crop
        </Button>
      </div>
    </>
  )
}
