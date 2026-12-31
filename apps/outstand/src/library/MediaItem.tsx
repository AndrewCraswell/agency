import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { toast } from "@buildkitgg/shadcn/toast"
import { Download, Ellipsis, Pin, PinOff, Play, Pencil, FolderOpen, Plus } from "lucide-react"
import { useState } from "react"
import type { Asset } from "../adapters/upload"
import { togglePinned } from "../application/library"
import { useOrganization } from "../context"
import { canSchedule } from "../domain/identity"
import { isVideoSource, videoThumbnail } from "../domain/media"
import { createPost } from "../domain/posts"
import { useSurface } from "../ui/useSurface"
import { MediaDetails } from "./MediaDetails"

export function formatOf(m: Asset) {
  const file = m.src

  return (
    file
      .match(/\.(jpe?g|png|webp|mp4|webm)$/i)?.[1]
      .toUpperCase()
      .replace("JPEG", "JPG") ?? "Image"
  )
}

export function MediaItem({ image, grid, mixed }: { image: Asset; grid: boolean; mixed: boolean }) {
  const { change, account, nameOf, edit } = useOrganization()
  const canEdit = canSchedule(account.session)
  const [selected, show] = useState(false)
  const { item: details, visibility } = useSurface(selected || undefined)
  const video = isVideoSource(image.src)

  const preview = grid ? "w-full aspect-[18/17] object-cover rounded-[10px]" : "size-14 rounded-lg object-cover"

  function start(editor: boolean) {
    const post = createPost("Social", image.workspaceId, image.name)
    post.asset = image.id
    post.alt = image.alt

    if (video) {
      post.video = true
      post.variants.videoSrc = image.src
    }

    const route = video ? "03.06" : "03.05"
    edit(post, editor ? route : undefined)
  }

  const [size, measure] = useState("")
  const format = formatOf(image)

  function pin() {
    change((w) => togglePinned(w, image.id))

    const toastId = toast.add({
      title: image.pinned ? "Unpinned " + image.name : "Pinned " + image.name,
      actionProps: {
        children: "Undo",
        onClick() {
          change((w) => {
            const item = w.media.find((asset) => asset.id === image.id && asset.workspaceId === image.workspaceId)

            if (item) {
              item.pinned = image.pinned
            }
          })
          toast.close(toastId)
        }
      }
    })
  }

  return (
    <article className={grid ? "grid min-w-0 gap-[14px] group" : "flex gap-4 items-center py-3 group"}>
      <div className="relative shrink-0">
        <Button
          variant="ghost"
          aria-label={"View " + image.name}
          onClick={() => show(true)}
          className="h-auto border-0 w-full block relative p-0 overflow-hidden"
        >
          {video ? (
            <>
              <video
                src={videoThumbnail(image.src)}
                aria-label={image.alt || image.name}
                className={preview}
                muted
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const seconds = Math.floor(e.currentTarget.duration)

                  if (Number.isFinite(seconds)) {
                    measure(Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"))
                  }
                }}
              />
              <span className="absolute inset-0 grid place-items-center">
                <span className="bg-background rounded-lg p-3">
                  <Play />
                </span>
              </span>
            </>
          ) : (
            <img
              src={image.src}
              alt={image.alt || image.name}
              onLoad={(e) => measure(e.currentTarget.naturalWidth + " × " + e.currentTarget.naturalHeight)}
              className={preview}
            />
          )}
        </Button>
        {canEdit && grid && (
          <Button
            variant="outline"
            size="icon"
            aria-pressed={image.pinned}
            aria-label={"Pin " + image.name}
            className={
              "absolute top-3 right-3 text-primary shadow-none motion-safe:transition-opacity " +
              (!image.pinned ? "opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : "")
            }
            onClick={pin}
          >
            <Pin />
          </Button>
        )}
      </div>
      <div className="flex items-start gap-2 min-w-0 grow">
        <div className="grow grid gap-1 min-w-0">
          <h3 className="truncate" title={image.name}>
            {image.name}
          </h3>
          <small className="flex items-center gap-2 whitespace-nowrap min-w-0">
            {mixed && (
              <span className="truncate" title={nameOf(image.workspaceId)}>
                {nameOf(image.workspaceId)}
              </span>
            )}
            <span>{format}</span>
            <span className="shrink-0">{size}</span>
            {!grid && image.origin && (
              <span className="truncate">
                {image.origin.provider} / v{image.origin.version}
              </span>
            )}
          </small>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-sm" aria-label={"Options for " + image.name}>
                <Ellipsis />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => show(true)}>
              <FolderOpen />
              {canEdit ? "Edit details" : "View details"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => start(false)}>
              <Plus />
              Create post
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => start(true)}>
              <Pencil />
              {video ? "Edit video" : "Edit image"}
            </DropdownMenuItem>
            {canEdit && (
              <DropdownMenuItem onClick={pin}>
                {image.pinned ? <PinOff /> : <Pin />}
                {image.pinned ? "Unpin" : "Pin"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              render={<a href={image.src} aria-label={"Download " + image.name} download={image.name} />}
            >
              <Download />
              Download
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {details && <MediaDetails visibility={visibility} asset={image} onClose={() => show(false)} />}
    </article>
  )
}
