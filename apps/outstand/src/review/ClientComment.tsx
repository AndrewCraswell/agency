import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { LoaderCircle, Send, Undo2, X } from "lucide-react"
import { useRef, useState } from "react"
import type { Post } from "../domain/model"
import { useDecision } from "./useDecision"

type ClientCommentProps = { post: Post; channel: string }

export function ClientComment({ post, channel }: ClientCommentProps) {
  const { busy, submit, reviewer } = useDecision(post)
  const input = useRef<HTMLInputElement>(null)
  const [drafts, setDrafts] = useState<Record<string, { text: string; removed: string }>>({})
  const { text, removed } = drafts[channel] ?? { text: "", removed: "" }

  const write = (value: string, previous = "") =>
    setDrafts((all) => ({ ...all, [channel]: { text: value, removed: previous } }))

  const draftAction = removed ? "Restore comment draft" : "Clear comment draft"

  return (
    <form
      className="relative mt-auto mb-24 max-lg:mb-6"
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault()

        if (busy || !reviewer || !text.trim()) {
          return
        }

        input.current?.focus()

        if (await submit({ action: "comment", text: text.trim(), channels: [channel] })) {
          write("")
        }
      }}
    >
      <Input
        ref={input}
        className={text || removed ? "h-14 pr-20" : "h-14 pr-12"}
        required
        aria-label="Add a comment"
        placeholder={removed ? "Draft cleared" : "Comment on " + channel}
        maxLength={4000}
        value={text}
        disabled={!reviewer}
        readOnly={busy}
        onChange={(e) => write(e.target.value)}
      />
      {(text || removed) && (
        <Button
          className="absolute top-2.5 right-11"
          size="icon"
          type="button"
          aria-label={draftAction}
          title={draftAction}
          disabled={!reviewer || busy}
          variant="ghost"
          onClick={() => {
            write(removed, text)
            input.current?.focus()
          }}
        >
          {removed ? <Undo2 /> : <X />}
        </Button>
      )}
      <Button
        className="absolute top-2.5 right-2"
        size="icon"
        type="submit"
        aria-label="Send comment"
        disabled={!reviewer || busy || !text.trim()}
        variant="ghost"
      >
        {busy ? <LoaderCircle className="motion-safe:animate-spin" /> : <Send />}
      </Button>
      <output className="sr-only">{removed && "Draft cleared. Choose Restore comment draft to undo."}</output>
    </form>
  )
}
