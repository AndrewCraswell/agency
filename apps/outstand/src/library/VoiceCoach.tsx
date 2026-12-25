import { Button } from "@buildkitgg/shadcn/button"
import { Sparkles, Undo2 } from "lucide-react"
import { useEffect, useState } from "react"
import { type BrowserModel, reviewWording, suggest, voiceExamples } from "../application/writing"
import { useOrganization } from "../context"
import type { Workspace } from "../domain/model"

function quantity(n: number, label: string) {
  return n + " " + label + (n === 1 ? "" : "s")
}

function browserModel() {
  const browser: Window & { LanguageModel?: BrowserModel } = window

  return browser.LanguageModel
}

export function VoiceCoach({
  brand,
  text,
  apply,
  channel = "Shared",
  reply = false
}: {
  brand: Workspace
  channel?: string
  reply?: boolean
  text: string
  apply: (text: string) => void
}) {
  const { data } = useOrganization()
  const allowed = data.preferences[brand.id + "Allow writing suggestions"] === "yes"
  const [available, setAvailable] = useState(false)
  const [busy, pending] = useState(false)
  const [error, fail] = useState("")
  const [proposal, setProposal] = useState<{ source: string; result: string }>()
  const [last, setLast] = useState<{ source: string; result: string }>()
  const corrected = reviewWording(text, brand.wording)

  const source = JSON.stringify([
    brand.id,
    brand.voice,
    brand.tones,
    brand.voiceExamples,
    brand.writingRules,
    brand.wording,
    channel,
    text
  ])

  const revision = proposal?.source === source && allowed ? proposal.result : undefined
  const preview = revision ?? (corrected !== text ? corrected : "")
  useEffect(() => {
    let active = true
    const model = allowed && browserModel()

    if (model) {
      void model
        .availability()
        .then((state) => {
          if (active) {
            setAvailable(state === "available")
          }
        })
        .catch(() => {
          if (active) {
            setAvailable(false)
          }
        })
    }

    return () => {
      active = false
    }
  }, [allowed])

  async function rewrite(shorter: boolean) {
    const model = browserModel()

    if (!model || busy || !allowed || !text.trim()) {
      return
    }

    pending(true)
    fail("")
    setProposal(undefined)

    try {
      const examples = voiceExamples(data.posts, brand.id, channel)
      const result = await suggest(model, { brand, text, shorter, channel, examples, reply })
      setProposal({ source, result })
    } catch {
      fail("The browser couldn’t rewrite this text. Your text is unchanged.")
    } finally {
      pending(false)
    }
  }

  return (
    <section aria-label="Writing suggestions" className="grid gap-3">
      <div className="flex items-center flex-wrap gap-2">
        <small>
          {quantity(text.match(/\S+/gu)?.length ?? 0, "word")} / {quantity(Array.from(text).length, "character")}
        </small>
        {allowed && available && (
          <>
            <Button variant="outline" size="sm" disabled={busy || !text.trim()} onClick={() => rewrite(false)}>
              <Sparkles />
              Rewrite
            </Button>
            <Button variant="outline" size="sm" disabled={busy || !text.trim()} onClick={() => rewrite(true)}>
              Shorten
            </Button>
          </>
        )}
        {last?.result === text && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              apply(last.source)
              setLast(undefined)
              setProposal(undefined)
            }}
          >
            <Undo2 />
            Undo
          </Button>
        )}
      </div>
      {allowed && !available && <small>On-device AI is unavailable. You can still check preferred wording.</small>}
      <div aria-live="polite" className="text-sm">
        {busy && "Rewriting on this device…"}
        {error}
        {preview && preview !== text && (
          <div className="space-y-3 rounded-lg p-3 bg-muted">
            <strong>{revision ? "On-device rewrite" : "Preferred wording"}</strong>
            <p className="max-h-40 overflow-auto whitespace-pre-wrap wrap-anywhere">{preview}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={preview.length > 60000 || busy}
                onClick={() => {
                  setLast({ source: text, result: preview })
                  apply(preview)
                  setProposal(undefined)
                }}
              >
                {revision ? "Use rewrite" : "Apply wording"}
              </Button>
              {revision && (
                <Button variant="ghost" size="sm" onClick={() => setProposal(undefined)}>
                  Dismiss
                </Button>
              )}
            </div>
          </div>
        )}
        {preview === text && text && "No changes suggested."}
      </div>
    </section>
  )
}
