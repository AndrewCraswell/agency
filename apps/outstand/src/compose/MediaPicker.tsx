import { Button } from "@buildkitgg/shadcn/button"
import { Check, Images, Upload } from "lucide-react"
import type { Asset } from "../adapters/upload"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import type { Post } from "../domain/model"
import { videoSource } from "../domain/posts"
import { useMediaUpload } from "../library/useMediaUpload"
import { Field } from "../ui/Field"

type Props = {
  post: Post
  update: (patch: Partial<Post>) => void
  close: () => void
}

export function MediaPicker({ post, update, close }: Props) {
  const { data, go } = useOrganization()
  const article = post.format === "Article"
  const photosOnly = article || !!post.asset
  const library = data.media.filter((item) => item.workspaceId === post.workspaceId)

  const clips = data.posts.flatMap((item) =>
    item.workspaceId === post.workspaceId && videoSource(item)
      ? [{ id: item.asset, name: item.title, alt: item.alt, src: videoSource(item) }]
      : []
  )

  const videos = [...clips, ...library.filter((item) => isVideoSource(item.src))]
  const selected = [post.asset, ...(post.gallery ?? [])]
  const full = !article && selected.length >= 10

  function attach(item: Pick<Asset, "id" | "src" | "alt">) {
    if (isVideoSource(item.src)) {
      if (!photosOnly) {
        update({ asset: item.id, alt: item.alt, video: true, variants: { ...post.variants, videoSrc: item.src } })
        close()
      }

      return
    }

    if (full || selected.includes(item.id)) {
      return
    }

    update(post.asset && !article ? { gallery: [...(post.gallery ?? []), item.id] } : { asset: item.id, alt: item.alt })

    if (article) {
      close()
    }
  }

  const { busy, choose, controls } = useMediaUpload({ workspaceId: post.workspaceId, photosOnly, onSaved: attach })

  return (
    <div id="media-picker" className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => go("10.04")}>
          <Images /> Media library
        </Button>
        <Button variant="outline" disabled={busy || full} onClick={choose}>
          <Upload /> {photosOnly ? "Upload image" : "Upload media"}
        </Button>
      </div>
      {controls}
      {!photosOnly && videos.length > 0 && (
        <section className="grid gap-2">
          <h3>Videos</h3>
          {[...new Map(videos.map((video) => [video.src, video])).values()].map((video) => (
            <Button
              key={video.src}
              variant="outline"
              className="justify-start w-fit max-w-full"
              disabled={busy}
              onClick={() => attach(video)}
            >
              <span className="truncate">Use video from {video.name}</span>
            </Button>
          ))}
        </section>
      )}
      <div className="flex gap-2 flex-wrap max-h-60 overflow-y-auto p-1">
        {library
          .filter((item) => !isVideoSource(item.src))
          .map((item) => (
            <Button
              variant="outline"
              className="relative size-16 overflow-hidden p-0"
              aria-label={article ? "Use cover " + item.name : item.name}
              key={item.id}
              disabled={busy || full || selected.includes(item.id)}
              onClick={() => attach(item)}
            >
              <img className="size-full object-cover" src={item.src} alt="" />
              {selected.includes(item.id) && (
                <span className="absolute right-1 top-1 rounded-full bg-primary p-1 text-primary-foreground">
                  <Check />
                </span>
              )}
            </Button>
          ))}
      </div>
      {post.asset && <Field label="Alt text" value={post.alt} onChange={(alt) => update({ alt })} />}
    </div>
  )
}
