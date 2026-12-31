import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { ArrowUp, Images, RotateCcw, Type, Upload } from "lucide-react"
import { useState } from "react"
import type { Asset } from "../adapters/upload"
import { matchesMedia } from "../application/library"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import type { Post } from "../domain/model"
import { acceptsTextOnly, channelPhotos, supportsComment, hasVideo } from "../domain/posts"
import { MediaSearch } from "../library/MediaSearch"
import { useMediaUpload } from "../library/useMediaUpload"
import { FirstCommentField } from "./FirstCommentField"
import { PhotoStrip } from "./PhotoStrip"

function ChannelUpload({ workspaceId, onSaved }: { workspaceId: string; onSaved: (asset: Asset) => void }) {
  const { busy, choose, controls } = useMediaUpload({ workspaceId, photosOnly: true, onSaved })

  return (
    <>
      <Button variant="outline" disabled={busy} onClick={choose}>
        <Upload /> Upload image
      </Button>
      {controls}
    </>
  )
}

export function ChannelMedia({
  post,
  channel,
  update,
  slide,
  onSlide
}: {
  post: Post
  channel: string
  update: (patch: Partial<Post>) => void
  slide?: number
  onSlide: (n: number) => void
}) {
  const { data } = useOrganization()
  const options = data.media.filter((image) => image.workspaceId === post.workspaceId && !isVideoSource(image.src))
  const [query, search] = useState("")
  const results = options.filter((image) => matchesMedia(image, query))
  const custom = post.channelMedia?.[channel]

  function setPhotos(photos?: ReturnType<typeof channelPhotos>) {
    const channelMedia = { ...post.channelMedia }

    if (photos) {
      channelMedia[channel] = photos
    } else {
      delete channelMedia[channel]
    }

    update({ channelMedia: Object.keys(channelMedia).length ? channelMedia : undefined })
  }

  function customize() {
    if (hasVideo(post, channel)) {
      setPhotos([])

      return
    }

    setPhotos(
      channelPhotos(post, channel).map((photo) => ({
        ...photo,
        alt: photo.alt || options.find((image) => image.id === photo.asset)?.alt || ""
      }))
    )
  }

  if (!custom && slide !== undefined) {
    return <PhotoStrip post={post} update={update} onAdd={customize} focus={slide} onSelect={onSlide} />
  }

  return (
    <section data-motion="reveal" className="space-y-3" aria-label={channel + " media"}>
      <div className="flex flex-wrap gap-2 items-center">
        {custom ? (
          <Button variant="outline" onClick={() => setPhotos()}>
            <RotateCcw />
            Use shared media
          </Button>
        ) : (
          <Button variant="outline" onClick={customize}>
            <Images />
            Customize media
          </Button>
        )}
        {acceptsTextOnly(channel) && (
          <Button variant="outline" aria-pressed={custom?.length === 0} onClick={() => setPhotos([])}>
            <Type />
            Text only
          </Button>
        )}
        <small>{custom ? "Only on " + channel : "Using shared media"}</small>
      </div>
      {custom && (
        <>
          <MediaSearch query={query} change={search} count={results.length} />
          <div data-motion="reveal" className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1">
            {results.map((image) => {
              const index = custom.findIndex((item) => item.asset === image.id)

              return (
                <Button
                  className="relative size-14 overflow-hidden p-0"
                  key={image.id}
                  variant="outline"
                  aria-label={image.name}
                  title={image.name}
                  aria-pressed={index !== -1}
                  disabled={index === -1 && custom.length >= 10}
                  onClick={() =>
                    setPhotos(
                      index === -1
                        ? [...custom, { asset: image.id, alt: image.alt }]
                        : custom.filter((item) => item.asset !== image.id)
                    )
                  }
                >
                  <img src={image.src} className="size-full object-cover" alt="" />
                  {index !== -1 && (
                    <span className="absolute top-0 left-0 px-1.5 bg-primary text-primary-foreground rounded-br-md text-xs">
                      {index + 1}
                    </span>
                  )}
                </Button>
              )
            })}
          </div>
          {custom.length < 10 && (
            <ChannelUpload
              key={post.id + ":" + channel + ":" + post.workspaceId}
              workspaceId={post.workspaceId}
              onSaved={(image) => {
                if (!custom.some((item) => item.asset === image.id)) {
                  setPhotos([...custom, { asset: image.id, alt: image.alt }])
                }
              }}
            />
          )}
          {custom.map((item, i) => (
            <div key={item.asset} className="flex gap-2 items-center">
              <span className="text-sm tabular-nums">{i + 1}</span>
              <Input
                aria-label={channel + " photo " + (i + 1) + " alt text"}
                placeholder="Describe this photo"
                maxLength={60000}
                value={item.alt}
                onChange={(e) =>
                  setPhotos(custom.map((photo) => (photo === item ? { ...photo, alt: e.target.value } : photo)))
                }
              />
              <Button
                size="icon"
                variant="ghost"
                disabled={!i}
                aria-label={"Move photo " + (i + 1) + " up"}
                onClick={() => {
                  const next = [...custom]
                  next.splice(i, 1)
                  next.splice(i - 1, 0, item)
                  setPhotos(next)
                }}
              >
                <ArrowUp />
              </Button>
            </div>
          ))}
        </>
      )}
      {channel !== "Instagram" && supportsComment(channel) && (
        <FirstCommentField channel={channel} post={post} update={update} />
      )}
    </section>
  )
}
