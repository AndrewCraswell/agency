import { Button } from "@buildkitgg/shadcn/button"
import { ImagePlus, SlidersHorizontal } from "lucide-react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"

export function PhotoStrip({
  post,
  update,
  onAdd,
  focus,
  onSelect
}: {
  post: Post
  update: (patch: Partial<Post>) => void
  onAdd: () => void
  focus?: number
  onSelect?: (index: number) => void
}) {
  const { data, edit } = useOrganization()
  const ids = [post.asset, ...(post.gallery ?? [])]

  return (
    <div className="flex items-center flex-wrap gap-2.5">
      {ids.map((id, i) => {
        const image = data.media.find((m) => m.id === id)

        if (!image) {
          return null
        }

        return (
          <Button
            key={id}
            aria-label={onSelect ? "Crop photo " + (i + 1) : "Make " + image.name + " the cover"}
            aria-pressed={onSelect ? focus === i : undefined}
            variant="ghost"
            className="relative size-16 min-[1281px]:w-[98px] min-[1281px]:h-[89px] p-0 overflow-hidden aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2"
            onClick={() =>
              onSelect
                ? onSelect(i)
                : i > 0 &&
                  update({
                    asset: id,
                    alt: post.variants["alt-" + id] ?? image.alt,
                    variants: { ...post.variants, ["alt-" + post.asset]: post.alt },
                    gallery: ids.filter((k) => k !== id)
                  })
            }
          >
            <img className="h-full w-full object-cover" src={image.src} alt={image.alt} />
            <span className="absolute top-1.5 left-1.5 bg-black/65 text-white rounded-md size-6 grid place-items-center text-xs">
              {i + 1}
            </span>
          </Button>
        )
      })}
      <Button
        className="size-16 min-[1281px]:size-[89px] min-[1281px]:ml-1.5 bg-muted text-primary"
        variant="secondary"
        aria-label={onSelect ? "Customize media" : "Add another photo"}
        onClick={onAdd}
      >
        <ImagePlus />
      </Button>
      <Button
        className="ml-auto w-[135px] text-[13px]"
        variant="outline"
        onClick={() => (onSelect ? onAdd() : edit(post, "03.05"))}
      >
        <SlidersHorizontal />
        <span className="grow">Edit media</span>
      </Button>
    </div>
  )
}
