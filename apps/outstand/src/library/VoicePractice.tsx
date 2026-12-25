import { Button } from "@buildkitgg/shadcn/button"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Bookmark, Plus, RefreshCw, Sparkles } from "lucide-react"
import { useState } from "react"
import { voiceExamples } from "../application/writing"
import { useOrganization } from "../context"
import type { Workspace } from "../domain/model"
import { VoiceCoach } from "./VoiceCoach"

type VoicePracticeProps = { brand: Workspace; update: (brand: Workspace) => void; onExamples: () => void }

export function VoicePractice({ brand, update, onExamples }: VoicePracticeProps) {
  const { posts } = useOrganization()
  const [practice, setPractice] = useState("")
  const [index, choose] = useState(0)
  const published = voiceExamples(posts, brand.id, "Shared").filter((example) => example.trim())
  const saved = brand.voiceExamples ?? []
  const examples = [...new Set([...saved, ...published])]
  const sample = examples[index] ?? examples[0]
  const value = practice.trim() || sample?.trim()
  const alreadySaved = value && saved.includes(value)

  return (
    <section className="rounded-2xl border px-[21px] pt-[22px] pb-[31px] mt-[10px]">
      <h2 className="text-xl font-bold">Test the voice</h2>
      <div className="relative mt-[38px]">
        <Textarea
          aria-label="Practice caption"
          value={practice}
          maxLength={60000}
          onChange={(e) => setPractice(e.target.value)}
          placeholder="Try a caption"
          rows={1}
          className="min-h-10 leading-5 max-h-44 pl-3 pr-10 py-[9px] shadow-none resize-none rounded-[10px]"
        />
        <Sparkles aria-hidden size={16} className="absolute top-3 right-3 text-muted-foreground pointer-events-none" />
      </div>
      <div className="mt-[51px] min-h-[178px]">
        {practice ? (
          <VoiceCoach brand={brand} text={practice} apply={setPractice} />
        ) : (
          <p className="text-lg wrap-anywhere leading-6 whitespace-pre-wrap" aria-label="Writing example">
            {sample ?? "Add an example or try a caption to test your brand voice."}
          </p>
        )}
      </div>
      <div className="grid grid-cols-[1fr_1.33fr] gap-4 mr-4 max-sm:grid-cols-1">
        <Button
          variant="secondary"
          className="relative text-[13px]"
          disabled={!practice && examples.length < 2}
          onClick={() => {
            if (practice) {
              setPractice("")
            } else {
              choose((index + 1) % examples.length)
            }
          }}
        >
          <RefreshCw className="absolute left-3" />
          {practice ? "Clear caption" : "Next example"}
        </Button>
        <Button
          variant="outline"
          className="relative shadow-none text-[13px]"
          disabled={!value || !!alreadySaved || value.length > 500 || saved.length >= 10}
          onClick={() => {
            if (value) {
              update({ ...brand, voiceExamples: [...saved, value] })
            }
          }}
        >
          <Bookmark className="absolute left-3" />
          {alreadySaved ? "Added to kit" : "Save as example"}
        </Button>
      </div>
      {value && value.length > 500 && (
        <p className="mt-3 text-muted-foreground">Shorten the caption to 500 characters to save it as an example.</p>
      )}
      <div className="border-t mt-[68px] pt-6">
        <small>
          {published.length} {published.length === 1 ? "example" : "examples"} from past posts
        </small>
        <Button variant="outline" onClick={onExamples} className="relative flex mt-7 w-[184px] text-[13px] shadow-none">
          <Plus className="absolute left-3" />
          Add example
        </Button>
      </div>
    </section>
  )
}
