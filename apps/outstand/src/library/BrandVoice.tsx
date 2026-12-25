import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Trash2, Plus, Check, X } from "lucide-react"
import type { Workspace } from "../domain/model"
import { BrandTones } from "./BrandTones"
import { VoicePractice } from "./VoicePractice"

type BrandVoiceProps = { brand: Workspace; update: (next: Workspace) => void; onExamples: () => void }

export function BrandVoice({ brand, update, onExamples }: BrandVoiceProps) {
  const wording = brand.wording ?? []
  const rules = brand.writingRules ?? []

  return (
    <div className="grid lg:grid-cols-[1.26fr_1fr] gap-7 pt-[22px] items-start">
      <section className="min-w-0">
        <h2 className="text-xl font-bold mb-[33px]">How {brand.name} sounds</h2>
        <Textarea
          aria-label="Brand voice"
          value={brand.voice}
          maxLength={60000}
          className="min-h-[148px] max-h-80 md:text-base p-4 leading-[22px] rounded-2xl resize-none border-border shadow-none mb-5"
          onChange={(e) => update({ ...brand, voice: e.target.value })}
        />
        <BrandTones tones={brand.tones ?? []} onChange={(tones) => update({ ...brand, tones })} />
        <h2 className="mt-10 mb-5 font-bold">Writing rules</h2>
        <div className="grid gap-[17px]">
          {rules.map((rule, i) => (
            <div key={i} className="flex items-center gap-3 group">
              {/^(?:avoid|never|no |don’t|don't|skip)/i.test(rule.trim()) ? (
                <X size={17} className="shrink-0 text-destructive" aria-hidden />
              ) : (
                <Check size={17} className="shrink-0 text-primary" aria-hidden />
              )}
              <Input
                className="border-transparent shadow-none px-1.5 hover:border-input focus-visible:border-input"
                maxLength={250}
                value={rule}
                aria-label={"Rule " + (i + 1)}
                onChange={(e) =>
                  update({ ...brand, writingRules: rules.map((v, j) => (j === i ? e.target.value : v)) })
                }
              />
              <Button
                variant="ghost"
                size="icon"
                className="pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                aria-label={"Remove rule " + (i + 1)}
                onClick={() => update({ ...brand, writingRules: rules.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          className="relative w-[161px] text-[13px] shadow-none mt-10"
          onClick={() => update({ ...brand, writingRules: [...rules, ""] })}
        >
          <Plus className="absolute left-3" />
          Add rule
        </Button>
        <div className="grid gap-4 border-t mt-10 pt-5">
          <h2>Preferred wording</h2>
          <p className="text-sm text-muted-foreground">
            Check captions for these words and phrases before you share them.
          </p>
          {wording.map((pair, index) => (
            <div className="flex items-center gap-2" key={index}>
              {(["avoid", "prefer"] as const).map((key) => (
                <Input
                  key={key}
                  maxLength={250}
                  aria-label={(key === "avoid" ? "Avoid " : "Prefer ") + (index + 1)}
                  placeholder={key === "avoid" ? "Instead of" : "Use"}
                  value={pair[key]}
                  onChange={(e) =>
                    update({
                      ...brand,
                      wording: wording.map((v, i) => (i === index ? { ...v, [key]: e.target.value } : v))
                    })
                  }
                />
              ))}
              <Button
                variant="ghost"
                size="icon"
                aria-label={"Remove phrase " + (index + 1)}
                onClick={() => update({ ...brand, wording: wording.filter((_, i) => i !== index) })}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={wording.length >= 40}
            onClick={() => update({ ...brand, wording: [...wording, { avoid: "", prefer: "" }] })}
          >
            <Plus />
            Add phrase
          </Button>
        </div>
      </section>
      <VoicePractice brand={brand} update={update} onExamples={onExamples} />
    </div>
  )
}
