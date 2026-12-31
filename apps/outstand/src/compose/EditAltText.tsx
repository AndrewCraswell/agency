import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { ChevronLeft, ChevronRight, ImageIcon } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { Artwork } from "../ui/Artwork"
import { usePostAccess } from "./usePostAccess"

export function EditAltText({ parent }: { parent: string }) {
  const { setDraft, data, go, draft: p } = useOrganization()
  const assets = [p.asset, ...(p.gallery ?? [])]
  const [i, move] = useState(0)

  const [texts, describe] = useState(() =>
    assets.map((id, index) =>
      index ? (p.variants["alt-" + id] ?? data.media.find((m) => m.id === id)?.alt ?? "") : p.alt
    )
  )

  const alt = texts[i]
  const original = data.media.find((m) => m.id === assets[i])?.alt.trim()
  const [previous, remember] = useState<{ index: number; text: string }>()

  const { editable } = usePostAccess()

  if (!editable) {
    return <p>This post is read-only. Start a new draft to make changes.</p>
  }

  return (
    <>
      <div className="mt-5 h-[294px] shrink-0">
        <Artwork post={{ ...p, asset: assets[i], alt }} cover />
      </div>
      <Label className="grid gap-8 mt-7 text-base font-semibold">
        Alt text
        <Textarea
          className="min-h-[149px] p-4 font-normal md:text-[15px] resize-none rounded-xl shadow-none"
          value={alt}
          onChange={(e) => {
            remember(undefined)
            describe(texts.with(i, e.target.value))
          }}
        />
      </Label>
      <div className="grid gap-2 mt-3">
        {previous?.index === i && (
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() => {
              describe(texts.with(i, previous.text))
              remember(undefined)
            }}
          >
            Undo replacement
          </Button>
        )}
        {previous?.index !== i && original && original !== alt && (
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() => {
              remember({ index: i, text: alt })
              describe(texts.with(i, original))
            }}
          >
            <ImageIcon />
            Use library description
          </Button>
        )}
        <small>Describe what someone needs to know about this photo in the context of your post.</small>
      </div>
      <div className="flex items-center gap-3">
        <small>
          Photo {i + 1} of {assets.length}
        </small>
        <div className="grow" />
        <Button
          size="icon-sm"
          aria-label="Previous photo"
          variant="outline"
          disabled={i === 0}
          onClick={() => move(i - 1)}
        >
          <ChevronLeft />
        </Button>

        <Button
          size="icon-sm"
          aria-label="Next photo"
          variant="outline"
          disabled={i === assets.length - 1}
          onClick={() => move(i + 1)}
        >
          <ChevronRight />
        </Button>
        <small>{alt.length} characters</small>
      </div>
      <div className="mt-auto flex justify-end gap-3 border-t pt-5">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="min-w-40"
          onClick={() => {
            const variants = { ...p.variants }
            assets.slice(1).forEach((asset, index) => {
              variants["alt-" + asset] = texts[index + 1]
            })
            setDraft({ ...p, alt: texts[0], variants })
            go(parent)
          }}
        >
          Save alt text
        </Button>
      </div>
    </>
  )
}
