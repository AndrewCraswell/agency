import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader, CardFooter } from "@buildkitgg/shadcn/card"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import {
  Check,
  Plus,
  Pencil,
  NotebookText,
  Type,
  Clock,
  CalendarDays,
  Sparkles,
  Globe,
  RefreshCw,
  Link,
  Lock,
  X
} from "lucide-react"
import { useState } from "react"
import { suggestions, saveFirstWeek } from "../application/firstWeek"
import { useOrganization } from "../context"
import { weekday } from "../domain/dates"
import { plusDays, localDate, monday } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { Face } from "../ui/Face"

export function FirstWeek() {
  const { data, id, workspace, go, now, change, edit, create, settings } = useOrganization()

  const batchKey = "first-week-" + workspace.id
  const saved = data.preferences[batchKey]?.split(",")

  const drafts = data.posts
    .filter((p) => p.workspaceId === workspace.id && p.status === "Draft" && (!saved || saved.includes(p.id)))
    .sort((a, b) => a.date.localeCompare(b.date))

  const ideas = suggestions(data, workspace, now)
  const [excluded, exclude] = useState<string[]>([])
  const [removed, remove] = useState<string[]>([])
  const chosen = ideas.filter(({ post }) => !excluded.includes(post.id) && !removed.includes(post.id))

  function handleSave() {
    change(
      (w) =>
        saveFirstWeek(
          w,
          workspace.id,
          chosen.map((item) => item.post)
        ),
      "Saved private drafts"
    )
    go("12.09")
  }

  if (id === "12.07") {
    const available = ideas[0]?.available ?? 0
    const nextKey = "ideas-" + workspace.id

    const refresh = () => {
      if (available) {
        settings(nextKey, String(((Number(data.preferences[nextKey]) || 0) + Math.min(4, available - 1)) % available))
      }

      remove([])
      exclude([])
    }

    return (
      <>
        <header className="flex gap-3.5 items-start pt-3 pb-3">
          <div className="grow grid gap-1">
            <h1>A first week for {workspace.name}</h1>
            <p className="text-muted-foreground">Choose the ideas you want to keep. You can connect accounts later.</p>
          </div>
          <Button
            className="mt-1 w-44"
            disabled={available <= 1 && !removed.length}
            variant="outline"
            onClick={refresh}
          >
            <RefreshCw />
            New suggestions
          </Button>
          <Button className="mt-1 w-49" disabled={!chosen.length} onClick={handleSave}>
            <Check />
            <span className="grow">
              Save {chosen.length} {chosen.length === 1 ? "draft" : "drafts"}
            </span>
          </Button>
        </header>
        <section className="flex items-center gap-5 p-5 min-h-[94px] bg-[#f7f1ea] text-[#4a3025] dark:bg-muted dark:text-foreground rounded-xl mb-7">
          <span className="shrink-0 grid place-items-center [&>span]:size-12 [&_svg]:size-6">
            <Face name={workspace.name} large />
          </span>
          <div className="grow grid gap-2">
            <h2>
              Based on {data.preferences["source-" + workspace.id] ? workspace.site : "your posts"} and your brand kit
            </h2>
            <p>{ideas.length} ideas for next week. Check times, products and prices before sending them for review.</p>
          </div>
          <Button variant="outline" className="w-44" onClick={() => go("12.02")}>
            <Globe />
            <span className="grow">View sources</span>
          </Button>
        </section>
        <div className="grid sm:grid-cols-2 min-[72rem]:grid-cols-4 gap-5 mb-8">
          {ideas.map(({ post, origin }) => {
            if (removed.includes(post.id)) {
              return null
            }

            const article = post.format === "Article"
            const channel = post.channels[0] || post.format
            const single = post.asset && !post.video ? " photo" : " post"
            const excerpt = post.body.split(/\n\s*\n/)[0]

            return (
              <Card key={post.id} className="min-w-0 min-h-[524px] py-3 pb-[21px] gap-5">
                <CardHeader className="flex justify-between items-center px-3.5">
                  <Label className="gap-3 font-semibold">
                    <Checkbox
                      checked={!excluded.includes(post.id)}
                      onCheckedChange={(on) =>
                        exclude(on ? excluded.filter((id) => id !== post.id) : [...excluded, post.id])
                      }
                    />
                    {new Date(post.date).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric"
                    })}
                  </Label>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={"Dismiss " + post.title}
                    onClick={() => remove([...removed, post.id])}
                  >
                    <X />
                  </Button>
                </CardHeader>
                <CardContent className="grow min-w-0 px-3 gap-3.5">
                  <div
                    className={
                      "h-[184px] rounded-lg overflow-hidden mt-[3px] mb-1 " +
                      (article ? "bg-[#f8ecda] text-[#653e30]" : "bg-secondary text-secondary-foreground")
                    }
                  >
                    {post.asset && !article ? (
                      <Artwork post={post} cover />
                    ) : (
                      <div className="p-4 grid gap-6">
                        <span className="uppercase font-semibold tracking-widest text-[11px]">{channel}</span>
                        <div
                          className={
                            article
                              ? "font-serif text-[29px] font-medium leading-10 line-clamp-3"
                              : "font-semibold text-[22px] leading-[30px] line-clamp-3"
                          }
                        >
                          {article ? post.title : post.body.split(/(?<=[.!?])\s/)[0] || post.title}
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="text-primary text-xs font-semibold">
                    {article ? "Blog article" : channel + (post.gallery?.length ? " carousel" : single)}
                  </span>
                  <h2 className="wrap-anywhere text-[17px] leading-[22px] font-bold">{post.title}</h2>
                  <p className="line-clamp-4 text-muted-foreground leading-[19px]">{excerpt}</p>
                  <small className="flex gap-2 items-center mt-auto mb-2">
                    <Link size={14} />
                    <span className="truncate">{origin}</span>
                  </small>
                </CardContent>
                <CardFooter className="px-3 grid grid-cols-2 gap-2 [&_button]:text-[13px] [&_button]:font-semibold">
                  <Button variant="outline" onClick={() => edit(post, "12.08")}>
                    <Pencil />
                    <span className="grow">Edit</span>
                  </Button>
                  <Button variant="secondary" onClick={() => edit({ ...post, id: post.id + "-rewrite" }, "12.08")}>
                    <Sparkles />
                    <span className="grow">Rewrite</span>
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </div>
        {!ideas.length && <p>Import a website or write a post to start planning your week.</p>}
        {!!removed.length && (
          <Button variant="outline" onClick={() => remove([])}>
            Restore dismissed ideas
          </Button>
        )}
        <p className="flex gap-3 items-center px-4 h-12 bg-secondary text-secondary-foreground text-[13px] rounded-lg">
          <Lock size={16} />
          Saving creates private drafts. It won’t publish anything or notify the client.
        </p>
      </>
    )
  }

  const visible = id === "12.09" ? drafts : []
  const start = visible.find((p) => p.date)?.date
  const first = monday(start ? new Date(start) : now)
  const startDay = localDate(first)
  const endDay = localDate(plusDays(first, 7))

  const planned = data.posts.filter(
    (p) => p.workspaceId === workspace.id && p.status !== "Draft" && p.date >= startDay && p.date < endDay
  ).length

  const remaining = visible.filter(
    (post, i) =>
      !post.date || post.date >= endDay || visible.slice(0, i).some((p) => p.date.startsWith(post.date.slice(0, 10)))
  )

  return (
    <>
      <div className="flex items-start gap-4 pt-3">
        <div className="grow mb-4 space-y-1">
          <h1>{visible.length ? "Your first week" : workspace.name}</h1>
          <p className="text-muted-foreground">
            {visible.length
              ? new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).formatRange(
                  first,
                  plusDays(first, 6)
                )
              : "Your weekly target is " + workspace.goal + " posts. Pick a day to start a draft."}
          </p>
        </div>
        {!!visible.length && (
          <Button className="w-43 text-[13px]" onClick={() => go("02.01")}>
            <CalendarDays />
            Open planner
          </Button>
        )}
      </div>
      {!!visible.length && (
        <div className="min-h-[116px] p-5 flex gap-4 items-center bg-[#133930] text-white rounded-xl">
          <span className="size-12 bg-secondary text-secondary-foreground rounded-lg grid place-items-center">
            <Check size={16} />
          </span>
          <div className="grow">
            <h2 className="text-xl">
              {visible.length} {visible.length === 1 ? "draft" : "drafts"} saved
            </h2>
            <p className="text-white/80 mt-2">
              Only your team can see these drafts. They count toward your target when you send them for review.
            </p>
          </div>
          <Button
            className="w-[146px] bg-background text-foreground text-[13px]"
            variant="secondary"
            onClick={() => go("02.01")}
          >
            <Pencil />
            Edit drafts
          </Button>
        </div>
      )}
      <Card className={visible.length ? "ring-0 px-0 gap-[35px] pt-5 pb-4 [&>div]:px-0" : "gap-12 pb-13"}>
        <CardHeader className="flex items-center gap-4">
          <h2 className="grow">{visible.length ? "Your draft calendar" : "Your first week"}</h2>
          {!visible.length && (
            <Button className="w-43" onClick={() => go("12.07")}>
              <Sparkles />
              Suggest a week
            </Button>
          )}
          <Badge variant="secondary" className={"px-4 h-6 rounded-md " + (visible.length ? "min-w-[166px]" : "mx-1")}>
            {planned} of {workspace.goal}
            {visible.length ? " planned" : ""}
          </Badge>
          {!visible.length && (
            <Button className="w-50" variant="outline" onClick={() => go("01.02")}>
              <Plus />
              Edit weekly target
            </Button>
          )}
        </CardHeader>
        <CardContent className={"grid grid-cols-7 " + (visible.length ? "gap-2" : "gap-[18px]")}>
          {Array.from({ length: 7 }, (_, i) => plusDays(first, i)).map((day) => {
            const key = localDate(day)
            const post = visible.find((p) => p.date.startsWith(key))

            return (
              <div
                key={key}
                className={
                  visible.length
                    ? "grid min-w-0 text-center border rounded-xl pt-3.5 gap-4 h-[278px] grid-rows-[auto_1fr] " +
                      (post ? "" : "bg-muted")
                    : "grid gap-6 min-w-0 text-center"
                }
              >
                <span className={visible.length ? "text-[13px] text-muted-foreground" : "text-sm font-medium"}>
                  {weekday(day)}
                </span>
                <Button
                  aria-label={post?.title || "Add post on " + weekday(day)}
                  className={
                    "grid min-w-0 gap-2 p-2 " +
                    (visible.length
                      ? "h-full w-full content-start gap-4 pb-5 text-left justify-stretch grid-cols-1 grid-rows-[100px_1fr_auto]"
                      : "h-38 bg-muted hover:bg-secondary")
                  }
                  variant={visible.length ? "ghost" : "outline"}
                  onClick={() => (post ? edit(post) : create("Social", key, workspace.id))}
                >
                  {post ? (
                    <>
                      <span
                        className={
                          "h-[100px] min-w-0 w-full [&_svg]:size-7! [&>span]:ring-0 " +
                          (post.format === "Article"
                            ? "[&>span]:bg-[#f8ecda] [&>span]:text-[#653e30]"
                            : "[&>span]:bg-secondary [&>span]:text-secondary-foreground")
                        }
                      >
                        {post.asset ? (
                          <Artwork post={post} cover />
                        ) : (
                          <span className="h-full grid place-items-center rounded-lg">
                            {post.format === "Article" ? <NotebookText /> : <Type />}
                          </span>
                        )}
                      </span>
                      <span className="line-clamp-2 text-[13px] font-semibold whitespace-normal self-start">
                        {post.title}
                      </span>
                      <Badge
                        className="justify-self-start rounded-md min-w-[70px] h-6 bg-muted text-muted-foreground"
                        variant="secondary"
                      >
                        Draft
                      </Badge>
                    </>
                  ) : (
                    <span
                      className={
                        visible.length
                          ? "self-center justify-self-center size-9 rounded-lg bg-background border text-primary grid place-items-center"
                          : ""
                      }
                    >
                      <Plus />
                    </span>
                  )}
                </Button>
              </div>
            )
          })}
        </CardContent>
      </Card>
      <section className={visible.length ? "space-y-5" : "pt-3 space-y-3"}>
        {(
          [
            [
              workspace.voice ? "Brand kit ready" : "Set up your brand kit",
              "Review the colors and tone from your website.",
              "Review brand kit",
              "12.02",
              Check
            ],
            [
              "Choose your destinations",
              "Connect the accounts you’ll use when you’re ready to publish.",
              "Connect accounts",
              "11.02",
              Clock
            ],
            ["Start with a draft", "Write a text post or article while you wait.", "Create a draft", "12.04", Type]
          ] as const
        ).map(([title, detail, action, page, Icon]) =>
          visible.length && page === "12.04" ? null : (
            <div
              key={page}
              className={
                "flex items-center gap-3 " + (visible.length ? "border rounded-xl min-h-20 p-4" : "py-6 first:mt-5")
              }
            >
              <span
                className={
                  "grid place-items-center size-10 rounded-lg " +
                  (page === "11.02" ? "bg-amber-50 text-amber-800" : "bg-secondary")
                }
              >
                <Icon size={18} />
              </span>
              <div className="grow">
                <h3>{title}</h3>
                <small>{detail}</small>
              </div>
              <Button className="w-50" variant={page === "12.04" ? "default" : "outline"} onClick={() => go(page)}>
                {action}
              </Button>
            </div>
          )
        )}
      </section>
      {!!remaining.length && (
        <div className="grid gap-3">
          <h2>Other drafts</h2>
          <div className="grid grid-cols-4 gap-3">
            {remaining.map((post) => (
              <Button key={post.id} variant="outline" className="justify-start h-16 min-w-0" onClick={() => edit(post)}>
                <Artwork post={post} />
                <span className="truncate">{post.title}</span>
              </Button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
