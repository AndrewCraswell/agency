import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Send } from "lucide-react"
import { useState } from "react"
import type { Post } from "../domain/model"
import { useDecision } from "./useDecision"

type ClientCommentProps = { post: Post }

export function ClientComment({ post }: ClientCommentProps) {
  const { busy, submit, reviewer } = useDecision(post)
  const [text, write] = useState("")

  return (
    <form
      className="relative mt-auto mb-24"
      onSubmit={async (e) => {
        e.preventDefault()

        if (text.trim() && (await submit({ action: "comment", text: text.trim() }))) {
          write("")
        }
      }}
    >
      <Input
        className="h-14 pr-12"
        required
        aria-label="Add a comment"
        placeholder="Add a comment"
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
