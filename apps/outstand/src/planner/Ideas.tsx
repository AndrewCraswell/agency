import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Plus, RefreshCw, Sparkles, CalendarClock, Check, X, Pencil } from "lucide-react"
import { useState } from "react"
import { addIdeas } from "../application/planning"
import { useOrganization } from "../context"
import { weeklyProgress, shortfalls } from "../domain/goals"
import { createPost, localDate, plusDays, monday } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { Face } from "../ui/Face"
import { Channels } from "./Channels"

export function Ideas() {
  const { workspace: current, workspaces, posts, edit, go, now, change, id, data, weekOffset } = useOrganization()
  const [offset, setOffset] = useState(0)
  const [versions, setVersions] = useState<Record<string, string>>({})
  const [skipped, skip] = useState<string[]>([])
  const [excluded, exclude] = useState<string[]>([])
  const [rewriting, rewrite] = useState("")
  const focus = id === "01.09"
  const start = plusDays(monday(now), weekOffset * 7)
  const rows = weeklyProgress(workspaces, posts, start).goals
  const published = posts.filter((p) => p.status === "Published")

  const priority =
    focus && !data.selected
      ? shortfalls(rows).find((row) => published.some((p) => p.workspaceId === row.workspace.id))
      : undefined

  const workspace = priority?.workspace ?? current
  const remaining = rows.find((row) => row.workspace.id === workspace.id)?.goals[0].remaining ?? 0
  const sources = published.filter((p) => p.workspaceId === workspace.id && !skipped.includes(p.id))

  if (focus && sources[0]?.asset) {
    const text = sources.findIndex((post) => post.format === "Text" && !post.asset)

    if (text > 1) {
      sources.splice(1, 0, ...sources.splice(text, 1))
    }
  }

  const suggestions = [...sources.slice(offset), ...sources.slice(0, offset)].slice(0, focus ? 2 : 3).map((p, i) => {
    const date = localDate(plusDays(now, i + 1)) + (i ? "T14:00" : "T10:00")
    const body = versions[p.id] ?? p.body

    const draft = {
      ...createPost(p.format, p.workspaceId, p.title, body),
      asset: p.asset,
      alt: p.alt,
      channels: [...p.channels],
      gallery: p.gallery,
      video: p.video,
      date
    }

    return { draft, source: p }
  })

  if (!focus) {
    return (
      <>
        <p className="pt-5 pb-[19px] text-muted-foreground">
          {workspace.voice || "Start with a published post and adapt it for your audience."}
        </p>
        {suggestions.map(({ draft, source }) => (
          <Card className="py-3.5 gap-0 min-h-[187px] -mx-0.5" key={source.id}>
            <CardContent className="grid grid-rows-[auto_40px_auto] content-between grow px-3.5">
              <h3 className="font-semibold text-base">{source.title}</h3>
              <p className="line-clamp-2 leading-5 text-muted-foreground">{source.body}</p>
              <Button
                variant="secondary"
                className="relative w-[167px]"
                onClick={() =>
                  edit({
                    ...draft,
                    date: data.preferences.slotDate ? data.preferences.slotDate + "T09:00" : draft.date
                  })
                }
              >
                <Plus className="absolute left-3" />
                Use this idea
              </Button>
            </CardContent>
          </Card>
        ))}
        {!sources.length && <p>No published posts yet.</p>}
        {sources.length > 1 && (
          <Button
            className="mt-12 -mx-0.5 relative"
            variant="outline"
            onClick={() => setOffset((offset + 1) % sources.length)}
          >
            <RefreshCw className="absolute left-3" />
            Try again
          </Button>
        )}
      </>
    )
  }

  const selected = suggestions.filter((s) => !excluded.includes(s.source.id))

  return (
    <>
      <div className="flex items-start gap-4 pt-6">
        <span className="[&>span]:size-[45px] [&_svg]:size-6">
          <Face name={workspace.name} large />
        </span>
        <div className="grid gap-1">
          <h1 className="text-2xl">{workspace.name}</h1>
          <p className="text-muted-foreground">
            {remaining ? remaining + (remaining === 1 ? " post" : " posts") + " short this week" : "Draft ideas"}
          </p>
        </div>
      </div>
      <div className="flex items-start gap-4 p-5 rounded-lg bg-secondary text-secondary-foreground mt-2.5 min-h-[97px]">
        <Sparkles className="size-5 shrink-0" />
        <div className="grid gap-3">
          <h3 className="text-base font-semibold">Ideas from recent posts</h3>
          <p>{workspace.voice || "Adapt a published post for a new audience."}</p>
        </div>
      </div>
      {suggestions.map(({ draft, source }) => (
        <Card key={source.id} className="py-[18px] min-h-[250px]">
          <CardContent className="grid grid-cols-[18px_1fr_34px] gap-x-4 px-[18px] gap-y-3">
            <Checkbox
              className="mt-1"
              aria-label={"Save draft of " + source.title}
              checked={!excluded.includes(source.id)}
              onCheckedChange={(v) => exclude(v ? excluded.filter((k) => k !== source.id) : [...excluded, source.id])}
            />
            <div className="min-w-0 grid gap-1">
              <h3 className="truncate text-[17px] font-semibold">{source.title}</h3>
              <small>
                {source.format === "Article" ? "Blog article" : source.format + " post"}, published{" "}
                {new Date(source.date).toLocaleDateString("en-US", { month: "long", day: "numeric" })}
              </small>
            </div>
            <Button
              className="-mt-1"
              size="icon-sm"
              variant="outline"
              aria-label={"Dismiss " + source.title}
              onClick={() => skip([...skipped, source.id])}
            >
              <X />
            </Button>
            <div className="col-start-2 col-span-2 flex gap-5 mt-3">
              <span className="w-[106px] h-[99px] shrink-0 [&>span]:bg-secondary [&>span]:text-primary [&>span]:ring-0 [&_svg]:size-6">
                <Artwork post={source} cover />
              </span>
              <div className="grid content-between grow gap-2">
                {rewriting === source.id ? (
                  <Textarea
                    className="field-sizing-fixed h-[70px]"
                    aria-label={"Draft for " + source.title}
                    value={draft.body}
                    onChange={(e) => setVersions({ ...versions, [source.id]: e.target.value })}
                  />
                ) : (
                  <p className="line-clamp-3 text-[15px] leading-5">{draft.body}</p>
                )}
                <Channels names={source.channels} />
              </div>
            </div>
            <div className="col-start-2 col-span-2 flex gap-2 items-center">
              <small className="flex items-center gap-2 grow text-[13px]">
                <CalendarClock size={15} />
                {new Date(draft.date).toLocaleString("en-US", {
                  month: "short",
                  weekday: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: draft.date.endsWith(":00") ? undefined : "2-digit"
                })}
              </small>
              <Button
                size="sm"
                className="w-[104px] justify-between"
                variant="outline"
                onClick={() => rewrite(rewriting === source.id ? "" : source.id)}
              >
                {rewriting === source.id ? <Check /> : <RefreshCw />}
                {rewriting === source.id ? "Done" : "Rewrite"}
              </Button>
              <Button size="sm" className="w-[96px] gap-4" variant="secondary" onClick={() => edit(draft)}>
                <Pencil />
                Edit
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {!suggestions.length && <p>No suggestions available.</p>}
      <small className="mt-8">You can edit these suggestions before saving. Drafts stay private.</small>
      <div className="mt-auto border-t pt-6 flex gap-3 justify-between [&_button]:text-[13px]">
        <Button
          className="w-[152px] relative"
          variant="outline"
          disabled={!skipped.length && sources.length <= suggestions.length}
          onClick={() => {
            skip([])
            exclude([])
            setOffset(offset + suggestions.length >= sources.length ? 0 : offset + suggestions.length)
          }}
        >
          <Sparkles className="absolute left-3" />
          New ideas
        </Button>
        <Button
          className="w-[224px] h-10 relative"
          disabled={!selected.length || selected.some((v) => !v.draft.body.trim())}
          onClick={() => {
            change(
              (w) =>
                addIdeas(
                  w,
                  workspace.id,
                  selected.map((v) => v.draft)
                ),
              "Saved private drafts"
            )
            go("02.07")
          }}
        >
          <Check className="absolute left-3" />
          Save {selected.length} {selected.length === 1 ? "draft" : "drafts"}
        </Button>
      </div>
    </>
  )
}
