import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Check, Link } from "lucide-react"
import { useState } from "react"
import { suggestions, editSuggestion } from "../application/firstWeek"
import { ChannelMark } from "../compose/ChannelMark"
import { WritingPopover } from "../compose/WritingPopover"
import { useOrganization } from "../context"
import { DateTimeFields } from "../delivery/DateTimeFields"
import { Face } from "../ui/Face"

type EditSourceProps = { parent: string }

export function EditSource({ parent }: EditSourceProps) {
  const { workspace, now, data, draft, go, change } = useOrganization()
  const ideas = suggestions(data, workspace, now)
  const rewrite = draft.id.endsWith("-rewrite")

  const item =
    ideas.find((i) => i.post.id === draft.id.replace(/-rewrite$/, "")) ??
    ideas.find((i) => i.post.format === "Text") ??
    ideas[0]

  const [summary, write] = useState(rewrite ? "" : item?.post.body || "")
  const [date, setDate] = useState(item?.post.date || "")

  if (!item) {
    return <Button onClick={() => go("12.02")}>Review brand kit</Button>
  }

  return (
    <>
      <div className="flex gap-3 items-center [&>span]:size-8">
        <Face name={workspace.name} />
        <h3>{workspace.name}</h3>
        <div className="flex items-center gap-3 ml-8 text-muted-foreground">
          {item.post.channels.map((channel) => (
            <span key={channel} className="flex items-center gap-2">
              <ChannelMark channel={channel} decorative />
              {channel}
            </span>
          ))}
        </div>
      </div>
      <section className="rounded-xl bg-secondary p-5 space-y-4 mt-3.5 min-h-[146px]">
        <h3 className="text-primary text-[11px] uppercase tracking-widest">
          {item.origin === workspace.site ? "From your website" : "From your posts"}
        </h3>
        <p className="line-clamp-3">“{item.source}”</p>
        <p className="flex items-center gap-2 text-primary text-[13px] font-semibold">
          <Link size={14} />
          {item.origin}
        </p>
      </section>
      <Label htmlFor="suggestion" className="mt-5">
        {rewrite ? "Rewrite draft" : "Draft"}
      </Label>
      <div className="border rounded-xl p-3.5 -mt-1 focus-within:ring-1 focus-within:ring-ring">
        <Textarea
          id="suggestion"
          maxLength={60000}
          placeholder={rewrite ? "Write a new version using the source above." : undefined}
          className="min-h-[144px] p-0 text-base border-0 shadow-none focus-visible:ring-0"
          value={summary}
          onChange={(e) => write(e.target.value)}
        />
        <div className="flex justify-between items-center gap-4">
          <WritingPopover
            channel={item.post.channels[0] || item.post.format}
            text={summary}
            apply={write}
            selection={() => [0, summary.length]}
          />
          <small>{item.post.format === "Text" ? "Text only" : item.post.format}</small>
        </div>
      </div>
      <div className="mt-6 grid gap-2">
        <div aria-hidden className="grid grid-cols-[1.4fr_1fr] gap-4 font-semibold text-[13px]">
          <span>Suggested date</span>
          <span>Suggested time</span>
        </div>
        <DateTimeFields label="Suggested" value={date} onChange={setDate} />
      </div>
      <small className="mt-4 text-sm">You can move this draft to another day in the planner.</small>
      <footer className="flex justify-between pt-5 border-t mt-auto">
        <Button variant="outline" className="w-[100px] text-[13px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-[170px] text-[13px]"
          disabled={!summary.trim() || !Number.isFinite(Date.parse(date))}
          onClick={() => {
            change((w) => editSuggestion(w, item.post.id, summary, date))
            go(parent)
          }}
        >
          <Check />
          <span className="grow">Keep changes</span>
        </Button>
      </footer>
    </>
  )
}
