import { Button } from "@buildkitgg/shadcn/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@buildkitgg/shadcn/sheet"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Bookmark, Trash2 } from "lucide-react"
import { useState } from "react"
import { voiceExamples } from "../application/writing"
import { useOrganization } from "../context"
import type { Workspace } from "../domain/model"
import type { SurfaceVisibility } from "../ui/useSurface"

type VoiceExamplesProps = {
  visibility: SurfaceVisibility
  brand: Workspace
  update: (brand: Workspace) => void
  onClose: () => void
}

export function VoiceExamples({ visibility, brand, update, onClose }: VoiceExamplesProps) {
  const { posts } = useOrganization()
  const [text, write] = useState("")
  const saved = brand.voiceExamples ?? []
  const examples = voiceExamples(posts, brand.id, "Shared")
  const value = text.trim()

  function add(example: string) {
    if (example && !saved.includes(example) && saved.length < 10) {
      update({ ...brand, voiceExamples: [...saved, example] })
    }
  }

  return (
    <Sheet
      {...visibility}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <SheetContent className="sm:max-w-[460px]">
        <SheetHeader className="border-b p-6 pr-14">
          <SheetTitle>Voice examples</SheetTitle>
          <SheetDescription>Save changes in the brand kit to keep your examples for {brand.name}.</SheetDescription>
        </SheetHeader>
        <div className="overflow-auto px-6 pb-6 space-y-5">
          {saved.length < 10 ? (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                add(value)
                write("")
              }}
            >
              <Textarea
                maxLength={500}
                value={text}
                onChange={(e) => write(e.target.value)}
                aria-label="New example"
                placeholder="Paste an example of the brand’s writing."
                className="min-h-28"
              />
              <Button type="submit" disabled={!value || saved.includes(value)}>
                <Bookmark />
                Add example
              </Button>
            </form>
          ) : (
            <p>Remove an example to add another.</p>
          )}
          {saved.length > 0 && <h3>Brand examples</h3>}
          {saved.map((example, index) => (
            <div key={example} className="flex gap-2 items-start border-t pt-4">
              <p className="grow wrap-anywhere whitespace-pre-wrap">{example}</p>
              <Button
                variant="ghost"
                size="icon"
                aria-label={"Remove example " + (index + 1)}
                onClick={() => update({ ...brand, voiceExamples: saved.filter((v) => v !== example) })}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <h3>Examples from past posts</h3>
          {examples.map((example, index) => (
            <div key={index} className="flex gap-2 items-start border-t pt-4">
              <p className="grow wrap-anywhere whitespace-pre-wrap">{example}</p>
              <Button
                size="icon"
                variant="outline"
                disabled={saved.includes(example) || saved.length >= 10 || !example.trim()}
                aria-label={"Save post " + (index + 1) + " as an example"}
                onClick={() => add(example.trim())}
              >
                <Bookmark />
              </Button>
            </div>
          ))}
          {!examples.length && <p>No published examples yet.</p>}
        </div>
      </SheetContent>
    </Sheet>
  )
}
