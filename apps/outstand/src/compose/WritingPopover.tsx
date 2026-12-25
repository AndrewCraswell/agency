import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { toast } from "@buildkitgg/shadcn/toast"
import { Copy, RefreshCw, Sparkles, Undo2, Redo2 } from "lucide-react"
import { useRef, useState } from "react"
import { type BrowserModel, reviewWording, suggest, voiceExamples } from "../application/writing"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"

type WritingPopoverProps = {
  text: string
  channel: string
  apply: (value: string) => void
  selection: () => [number, number]
}

export function WritingPopover({ text, apply, channel, selection }: WritingPopoverProps) {
  const { id, draft, queries, data } = useOrganization()
  const [open, toggle] = useState(id === "03.04")
  const [range, setRange] = useState([0, text.length])
  const [copy, write] = useState(text)
  const [mode, choose] = useState("Shorter")
  const [language, setLanguage] = useState("Spanish")
  const [tone, setTone] = useState("Friendly")
  const [undo, setUndo] = useState<string>()
  const [redo, setRedo] = useState<string>()
  const [busy, setBusy] = useState(false)
  const current = useRef(0)
  const workspace = queries.workspaces.find((c) => c.id === draft.workspaceId)
  const allowed = workspace && data.preferences[workspace.id + "Allow writing suggestions"] === "yes"

  const voice = workspace?.tones?.length
    ? new Intl.ListFormat("en-GB").format(workspace.tones)
    : workspace?.voice.split(".")[0]

  const revised = reviewWording(copy, workspace?.wording)
  const selected = text.slice(range[0], range[1])
  const next = text.slice(0, range[0]) + copy + text.slice(range[1])
  const full = range[0] === 0 && range[1] === text.length

  function replace(value: string) {
    setUndo(copy)
    setRedo(undefined)
    write(value)
  }

  async function rewrite(action: string) {
    const browser: Window & { LanguageModel?: BrowserModel } = window
    const model = browser.LanguageModel

    if (!workspace || !copy.trim()) {
      return
    }

    if (!allowed || !model) {
      toast.add({
        title: allowed
          ? "On-device AI is unavailable. You can still edit this text."
          : "Turn on writing suggestions in AI writing settings first."
      })

      return
    }

    const attempt = ++current.current
    setBusy(true)

    try {
      const result = await suggest(model, {
        brand: workspace,
        text: copy,
        shorter: action === "Shorter",
        targetLanguage: action === "Translate" ? language : undefined,
        tone: action === "Tone" ? tone : undefined,
        channel,
        examples: voiceExamples(data.posts, workspace.id, channel),
        reply: false
      })

      if (attempt === current.current) {
        replace(result)
      }
    } catch {
      if (attempt === current.current) {
        toast.add({ title: "The browser couldn’t rewrite this text. Your text is unchanged." })
      }
    } finally {
      if (attempt === current.current) {
        setBusy(false)
      }
    }
  }

  function setOpen(show: boolean) {
    current.current++
    setBusy(false)

    if (show) {
      const [start, end] = selection()
      setRange(end > start ? [start, end] : [0, text.length])
      write(end > start ? text.slice(start, end) : text)
      setUndo(undefined)
      setRedo(undefined)
    }

    toggle(show)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button aria-label="Review brand voice" variant="secondary" className="w-[150px] text-[13px]" />}
      >
        <Sparkles />
        <span className="grow">Write with AI</span>
      </PopoverTrigger>
      <PopoverContent
        className="w-[488px] rounded-2xl max-w-[calc(100vw-3rem)] max-h-[min(80vh,var(--available-height))] overflow-y-auto p-[22px] pb-8 gap-6"
        align="end"
        alignOffset={15}
        sideOffset={110}
      >
        <div className="flex items-center gap-3.5">
          <span className="rounded-lg bg-secondary p-2.5 text-primary">
            <Sparkles size={18} />
          </span>
          <div className="min-w-0">
            <PopoverTitle className="text-sm font-semibold">{workspace?.name} voice</PopoverTitle>
            <p className="text-[13px] truncate text-muted-foreground mt-1" title={workspace?.voice}>
              {voice || "Add a voice guide in the brand kit."}
            </p>
          </div>
        </div>
        <Tabs value={mode} onValueChange={choose}>
          <TabsList aria-label="Rewrite mode" className="w-full">
            {["Shorter", "Rephrase", "Tone", "Translate"].map((m) => (
              <TabsTrigger
                className="text-[13px]"
                disabled={busy}
                key={m}
                value={m}
                onClick={() => {
                  if (m === "Shorter" || m === "Rephrase") {
                    void rewrite(m)
                  }
                }}
              >
                {m}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {(mode === "Translate" || mode === "Tone") && (
          <div className="flex gap-3">
            {mode === "Translate" ? (
              <Choice
                label="Target language"
                value={language}
                options={["English", "French", "German", "Italian", "Japanese", "Portuguese", "Spanish"]}
                onChange={setLanguage}
              />
            ) : (
              <Choice
                label="Tone"
                value={tone}
                options={["Friendly", "Professional", "Playful", "Direct"]}
                onChange={setTone}
              />
            )}
            <Button variant="secondary" disabled={busy || !copy.trim()} onClick={() => rewrite(mode)}>
              {mode === "Translate" ? "Translate" : "Change tone"}
            </Button>
          </div>
        )}
        <Textarea
          aria-label="Revised caption"
          maxLength={60000}
          disabled={busy}
          className="min-h-[108px] max-h-48 resize-none shadow-none rounded-none border-0 p-0 leading-[22px] md:text-base"
          value={copy}
          onChange={(e) => {
            write(e.target.value)
            setUndo(selected)
            setRedo(undefined)
          }}
        />
        {copy !== revised && (
          <div className="space-y-2 bg-muted rounded-lg p-3">
            <strong>Preferred wording</strong>
            <p className="whitespace-pre-wrap wrap-anywhere max-h-32 overflow-auto">{revised}</p>
            <Button variant="secondary" disabled={busy || revised.length > 60000} onClick={() => replace(revised)}>
              Apply wording
            </Button>
          </div>
        )}
        <div className="flex gap-2.5 flex-wrap">
          <Button
            variant="outline"
            size="icon"
            disabled={busy || undo === undefined}
            aria-label="Undo"
            onClick={() => {
              if (undo !== undefined) {
                setRedo(copy)
                write(undo)
                setUndo(undefined)
              }
            }}
          >
            <Undo2 />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={busy || redo === undefined}
            aria-label="Redo"
            onClick={() => {
              if (redo !== undefined) {
                replace(redo)
              }
            }}
          >
            <Redo2 />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Copy caption"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(copy)
                toast.add({ title: "Copied caption" })
              } catch {
                toast.add({ title: "Couldn’t copy. Select and copy the text manually." })
              }
            }}
          >
            <Copy />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={busy || !copy.trim()}
            aria-label={"Rewrite using " + mode}
            title={mode}
            onClick={() => rewrite(mode)}
          >
            <RefreshCw className={busy ? "animate-spin" : ""} />
          </Button>
          <Button
            aria-label={full ? "Use caption" : "Replace selection"}
            className="ml-auto min-w-[178px] text-[13px]"
            disabled={busy || !copy.trim() || next === text || next.length > 60000}
            onClick={() => {
              apply(next)
              setOpen(false)
            }}
          >
            {busy ? "Rewriting…" : "Replace selection"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
