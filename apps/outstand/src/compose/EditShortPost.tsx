import { Button } from "@buildkitgg/shadcn/button"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Check, Sparkles, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { characterCount } from "../domain/posts"
import { usePostAccess } from "./usePostAccess"

const limit = 280

function suggestCaption(text: string) {
  if (characterCount(text, "X") <= limit) {
    return text
  }

  const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" })
  let caption = ""

  for (const { segment } of sentences.segment(text)) {
    if (characterCount(caption + segment.trimEnd(), "X") > limit) {
      break
    }

    caption += segment
  }

  return caption.trimEnd() || text
}

export function EditShortPost({ parent }: { parent: string }) {
  const { setDraft, go, draft: p } = useOrganization()
  const original = p.variants.X ?? p.body
  const [version, setVersion] = useState(() => suggestCaption(original))

  const { editable } = usePostAccess()

  if (!editable) {
    return <p>This post is read-only. Start a new draft to make changes.</p>
  }

  const over = characterCount(original, "X") - limit
  const count = characterCount(version, "X")
  const valid = !!version.trim() && count <= limit
  const others = p.channels.filter((c) => c !== "X")

  const apply = () => {
    setDraft({ ...p, variants: { ...p.variants, X: version } })
    go(parent)
  }

  return (
    <>
      <p className="mt-7 min-h-[46px] flex items-center gap-3 bg-amber-100/80 text-amber-900 dark:bg-amber-950 dark:text-amber-100 px-4 py-3 rounded-lg text-[13px]">
        <TriangleAlert size={16} />
        {over > 0
          ? "X is " + over + (over === 1 ? " character" : " characters") + " over the limit."
          : "Keep the X caption within 280 characters."}
      </p>
      <h2 className="mt-6">Suggested caption for X</h2>
      <div className="border rounded-xl p-3.5 space-y-3 focus-within:border-ring">
        <Textarea
          aria-label="Post for X"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          className="min-h-[124px] resize-none shadow-none border-0 focus-visible:ring-0 p-0 md:text-[15px] leading-[22px]"
        />
        <small className={valid ? "text-primary" : "text-destructive"} aria-live="polite">
          {valid ? "Fits on X" : count + " / 280"}
        </small>
      </div>
      <Button className="mt-4 text-[13px]" variant="secondary" disabled={!valid} onClick={apply}>
        <Sparkles />
        <span className="grow">Use this caption for X only</span>
      </Button>
      {others.length > 0 && (
        <div className="flex items-center gap-4 mt-16">
          <span className="bg-secondary rounded-lg p-2.5 text-primary">
            <Check size={17} />
          </span>
          <div>
            <h3>{new Intl.ListFormat("en-GB").format(others)}</h3>
            <small>Your shared caption will stay the same.</small>
          </div>
        </div>
      )}
      <Button
        variant="outline"
        className="mt-20 text-[13px]"
        disabled={!others.length}
        onClick={() => {
          const channelMedia = { ...p.channelMedia }
          delete channelMedia.X
          setDraft({
            ...p,
            channels: others,
            channelMedia: Object.keys(channelMedia).length ? channelMedia : undefined
          })
          go(parent)
        }}
      >
        Remove X from this post
      </Button>
      <div className="mt-auto flex gap-3 border-t pt-5 justify-end">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button className="w-40" onClick={apply} disabled={!valid}>
          Save changes
        </Button>
      </div>
    </>
  )
}
