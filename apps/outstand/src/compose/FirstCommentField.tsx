import { Label } from "@buildkitgg/shadcn/label"
import { Switch } from "@buildkitgg/shadcn/switch"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { useId } from "react"
import type { Post } from "../domain/model"
import { commentKey, commentSwitch } from "../domain/posts"

export function FirstCommentField({
  channel,
  post,
  update
}: {
  channel: string
  post: Post
  update: (changes: Partial<Post>) => void
}) {
  const id = useId()
  const key = commentKey(channel)
  const enabled = commentSwitch(channel)
  const on = post.variants[enabled] !== "off"
  const label = "First " + channel + " comment"

  return (
    <section className="grid gap-2">
      <div className="flex justify-between">
        <Label htmlFor={id}>{label}</Label>
        <Switch
          aria-label={"Include a first comment on " + channel}
          checked={on}
          onCheckedChange={(value) => update({ variants: { ...post.variants, [enabled]: value ? "on" : "off" } })}
        />
      </div>
      {on && (
        <Textarea
          id={id}
          className="min-h-16 max-h-40"
          maxLength={60000}
          placeholder="Write an optional follow-up"
          value={post.variants[key] ?? ""}
          onChange={(e) => update({ variants: { ...post.variants, [key]: e.target.value } })}
        />
      )}
    </section>
  )
}
