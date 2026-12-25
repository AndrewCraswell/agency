import { FileText, Type, Image } from "lucide-react"
import { useOrganization } from "../context"
import { isVideoSource, videoThumbnail } from "../domain/media"
import { type Post } from "../domain/model"

export function Artwork({
  post,
  cover = false,
  large = false,
  compact = false
}: {
  post: Post
  cover?: boolean
  large?: boolean
  compact?: boolean
}) {
  const { data } = useOrganization()
  const item = data.media.find((m) => m.id === post.asset)

  const thumbnail = compact ? "size-5 shrink-0 rounded" : "size-10 shrink-0 rounded-lg"
  const frame = cover ? "w-full h-full rounded-lg min-h-0" : thumbnail

  if (item && isVideoSource(item.src)) {
    return (
      <video
        className={large ? "max-h-96 w-full object-cover" : frame + " object-cover"}
        muted
        playsInline
        preload="metadata"
        src={videoThumbnail(item.src)}
        aria-label={post.alt || item.alt || item.name}
      />
    )
  }

  if (item) {
    return (
      <img
        className={large ? "max-h-96 w-full object-cover" : frame + " object-cover"}
        src={item.src}
        alt={post.alt || item.alt}
      />
    )
  }

  const Icon = { Text: Type, Article: FileText, Social: Image }[post.format]

  return (
    <span
      className={frame + " inline-grid place-items-center bg-muted text-muted-foreground ring-1 ring-inset ring-border"}
    >
      <Icon size={compact ? 14 : 18} aria-hidden="true" />
      <span className="sr-only">{post.format} post</span>
    </span>
  )
}
