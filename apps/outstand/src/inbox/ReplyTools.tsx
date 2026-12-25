import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { toast } from "@buildkitgg/shadcn/toast"
import { ThumbsUp, ThumbsDown, Copy, AtSign, Paperclip, Sparkles } from "lucide-react"
import { useState, type RefObject } from "react"
import { suggestReply } from "../application/replySuggestions"
import { useOrganization } from "../context"
import type { Organization } from "../domain/model"
import { VoiceCoach } from "../library/VoiceCoach"

export function ReplyTools({ chat }: { chat: Organization["conversations"][number] }) {
  const { data, settings } = useOrganization()
  const markKey = "resolve-reply-" + chat.id
  const feedbackKey = "reply-rating-" + chat.id

  async function copy() {
    try {
      await navigator.clipboard.writeText(chat.reply)
      toast.add({ title: "Reply copied" })
    } catch {
      toast.add({ title: "Select the reply and copy it manually." })
    }
  }

  return (
    <div className="flex flex-1 items-center flex-wrap gap-2 text-muted-foreground [&_label]:text-foreground">
      {(
        [
          ["Helpful", ThumbsUp],
          ["Needs work", ThumbsDown]
        ] as const
      ).map(([label, Icon]) => {
        const selected = data.preferences[feedbackKey] === label

        return (
          <Button
            key={label}
            variant={selected ? "secondary" : "ghost"}
            size="icon-xs"
            disabled={!chat.reply.trim()}
            aria-label={label}
            title={label}
            aria-pressed={selected}
            onClick={() => settings(feedbackKey, selected ? "" : label)}
          >
            <Icon />
          </Button>
        )
      })}
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Copy reply"
        title="Copy reply"
        disabled={!chat.reply.trim()}
        onClick={copy}
      >
        <Copy />
      </Button>
      {chat.state !== "Done" && (
        <Label className="ml-auto mr-4 gap-2 text-[13px]">
          <Checkbox
            checked={data.preferences[markKey] === "yes"}
            onCheckedChange={(checked) => settings(markKey, checked ? "yes" : "no")}
          />
          Mark as done
        </Label>
      )}
    </div>
  )
}

type NoteProps = { value: string; onChange: (text: string) => void; field: RefObject<HTMLTextAreaElement | null> }

export function NoteTools({ value, onChange, field }: NoteProps) {
  const [url, set] = useState("")
  const [open, show] = useState(false)

  function insert(text: string) {
    const pos = field.current?.selectionStart ?? value.length
    const next = value.slice(0, pos) + text + value.slice(pos)

    if (next.length > 60000) {
      toast.add({ title: "Shorten the note before adding more text." })

      return
    }

    onChange(next)
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(pos + text.length, pos + text.length)
    })
  }

  return (
    <div className="flex gap-1">
      <Button
        size="icon-xs"
        aria-label="Insert @ in note"
        title="Insert @ in note"
        variant="ghost"
        onClick={() => insert("@")}
      >
        <AtSign />
      </Button>
      <Popover open={open} onOpenChange={show}>
        <PopoverTrigger render={<Button variant="ghost" size="icon-xs" aria-label="Attach link" title="Attach link" />}>
          <Paperclip />
        </PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>Attach a link</PopoverTitle>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              insert(" " + url.trim() + " ")
              set("")
              show(false)
            }}
          >
            <Input
              type="url"
              pattern="https?://.+"
              required
              aria-label="Link"
              value={url}
              onChange={(e) => set(e.target.value)}
              placeholder="https://"
            />
            <Button type="submit">Add link</Button>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  )
}

type RewriteProps = {
  chat: Organization["conversations"][number]
  workspaceId: string
  channel: string
  value: string
  onApply: (value: string) => void
  compact?: boolean
}

export function RewriteDraft({ chat, workspaceId, channel, value, onApply, compact = false }: RewriteProps) {
  const { queries } = useOrganization()
  const brand = queries.workspaces.find((c) => c.id === workspaceId)
  const [open, toggle] = useState(false)
  const [text, write] = useState("")
  const [suggested, showSuggestion] = useState(false)

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          showSuggestion(!value.trim())
          write(!value.trim() && brand ? suggestReply(brand, chat) : value)
        }

        toggle(next)
      }}
    >
      <PopoverTrigger
        render={
          <Button
            size={compact ? "sm" : "default"}
            className={compact ? "gap-4 text-[13px] pr-4" : "relative [&_svg]:absolute [&_svg]:left-3 text-[13px]"}
            variant={compact ? "ghost" : "secondary"}
          />
        }
      >
        <Sparkles />
        {value.trim() ? "Rewrite" : "Suggest reply"}
      </PopoverTrigger>
      <PopoverContent
        className="w-[360px] max-w-[90vw] max-h-[min(80vh,var(--available-height))] overflow-y-auto gap-4"
        align={compact ? "end" : "start"}
      >
        <PopoverTitle>{suggested ? "Suggested reply" : "Rewrite reply"}</PopoverTitle>
        {brand && !suggested && (
          <Button
            variant="secondary"
            onClick={() => {
              write(suggestReply(brand, chat))
              showSuggestion(true)
            }}
          >
            <Sparkles /> Suggest reply
          </Button>
        )}
        {suggested && (
          <small>Based on recent messages and {brand?.name}’s voice. Review the details before using it.</small>
        )}
        <Textarea
          aria-label="New reply"
          placeholder="Write a new version"
          maxLength={60000}
          value={text}
          onChange={(e) => write(e.target.value)}
          className="min-h-28 max-h-56"
        />
        {brand && <VoiceCoach brand={brand} channel={channel} reply text={text} apply={write} />}
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => toggle(false)}>
            Cancel
          </Button>
          <Button
            disabled={!text.trim() || text === value}
            onClick={() => {
              onApply(text.trim())
              toggle(false)
            }}
          >
            {suggested ? "Use suggestion" : "Use this version"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
