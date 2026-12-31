import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Send } from "lucide-react"
import { useState } from "react"
import type { Post } from "../domain/model"
import { useDecision } from "./useDecision"

type ClientCommentProps = { post: Post; channel: string }

export function ClientComment({ post, channel }: ClientCommentProps) {
  const { busy, submit, reviewer } = useDecision(post)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const text = drafts[channel] ?? ""
  const write = (value: string) => setDrafts((all) => ({ ...all, [channel]: value }))

  return (
    <form
      className="relative mt-auto mb-24"
      onSubmit={async (e) => {
        e.preventDefault()

        if (text.trim() && (await submit({ action: "comment", text: text.trim(), channels: [channel] }))) {
          write("")
        }
      }}
    >
      <Input
        className="h-14 pr-12"
        required
        aria-label="Add a comment"
        placeholder={"Comment on " + channel}
        maxLength={4000}
        value={text}
        disabled={!reviewer || busy}
        onChange={(e) => write(e.target.value)}
      />
      <Button
        className="absolute top-2.5 right-2"
        size="icon"
        type="submit"
        aria-label="Send comment"
        disabled={!reviewer || busy || !text.trim()}
        variant="ghost"
      >
        <Send />
      </Button>
    </form>
  )
}
