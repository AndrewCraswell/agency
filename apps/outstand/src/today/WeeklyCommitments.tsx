import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverContent, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { ArrowRight, BookOpen, CopyPlus, Plug, Plus, Video } from "lucide-react"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import { canManage } from "../domain/identity"
import type { Workspace } from "../domain/model"
import { canOpen } from "../organization/access"
import { goalPost } from "./goalPost"

type Goal = {
  name: string
  actual: number
  count: number
  remaining: number
  period: string
  deadline: string
  from: string
  until: string
}

export function WeeklyCommitments({ workspace, goals, range }: { workspace: Workspace; goals: Goal[]; range: string }) {
  const { data, posts, edit, go, account, select } = useOrganization()
  const [weekly] = goals
  const remaining = goals.filter((g) => g.remaining)
  const disconnected = data.accounts.filter((a) => a.workspaceId === workspace.id && a.state === "Disconnected")

  return (
    <>
      <header className="pt-6 pb-7 border-b grid gap-2">
        <h1 className="text-2xl">{workspace.name}</h1>
        <p className="text-muted-foreground">{range}</p>
      </header>
      <div className="mt-1.5 px-6 pt-4 pb-6 rounded-2xl bg-[#153832] text-white grid gap-3">
        <h2 className="text-[22px]">
          {weekly.actual} of {weekly.count} posts planned
        </h2>
        <p className={remaining.length ? "text-amber-200" : "text-emerald-100"}>
          {remaining.length
            ? remaining.length +
              (remaining.length === 1 ? " target still needs attention." : " targets still need attention.")
            : "You’ve met all posting targets."}
        </p>
        {weekly.count > 0 && (
          <div aria-hidden="true" className="flex mt-3 gap-1 mb-2">
            {Array.from({ length: weekly.count }, (_, index) => (
              <span
                key={index}
                className={
                  index < weekly.actual ? "flex-1 h-2.5 rounded bg-[#79dbbb]" : "flex-1 h-2.5 rounded bg-white/20"
                }
              />
            ))}
          </div>
        )}
      </div>
      <section className="divide-y">
        {remaining.map((g) => {
          const article = g.name === "Blog article"
          const formatIcon = g.name === "Reel" ? Video : CopyPlus
          const Icon = article ? BookOpen : formatIcon
          const topic = g.name === "All posts" ? "" : g.name + " "

          const editable = posts.filter(
            (p) =>
              p.workspaceId === workspace.id &&
              p.date >= g.from &&
              p.date < g.until &&
              p.format !== "Article" &&
              !p.channels.includes(g.name) &&
              canEditPost(account.session, p.status) &&
              p.status !== "Published"
          )

          const choose =
            editable.length > 0 && !["All posts", "Blog article", "Reel", "Text", "Social"].includes(g.name)

          return (
            <div key={g.name + g.period} className="grid grid-cols-[38px_1fr] items-start gap-4 py-6 first:pt-3">
              <span className="size-[38px] grid place-items-center rounded-lg bg-amber-100/70 text-amber-800">
                <Icon size={19} />
              </span>
              <div className="space-y-3">
                <h3 className="text-[17px] font-semibold">
                  {article
                    ? g.remaining + (g.remaining === 1 ? " article" : " articles")
                    : g.remaining +
                      " " +
                      (g.name === "Reel" ? "Reel" : topic + "post") +
                      (g.remaining === 1 ? "" : "s")}{" "}
                  due by {g.deadline}
                </h3>
                <p className="text-muted-foreground">
                  {choose
                    ? "Add " +
                      g.name +
                      " to an existing post or write a new one. A cross-post counts once toward the total."
                    : g.actual +
                      " of " +
                      g.count +
                      " planned. Drafts count toward this goal once you send them for review."}
                </p>
                <div className="flex gap-3 pt-5 [&_button]:text-[13px]">
                  {choose && (
                    <Popover>
                      <PopoverTrigger render={<Button className="w-[200px]" />}>Choose a post</PopoverTrigger>
                      <PopoverContent align="start" className="max-h-60 overflow-y-auto">
                        {editable.map((p) => (
                          <Button
                            key={p.id}
                            className="justify-start"
                            variant="ghost"
                            onClick={() => edit({ ...p, channels: [...p.channels, g.name] })}
                          >
                            <span className="truncate">{p.title}</span>
                          </Button>
                        ))}
                      </PopoverContent>
                    </Popover>
                  )}
                  <Button
                    className={choose ? "w-[138px] relative" : "w-[200px]"}
                    variant="outline"
                    onClick={() => edit(goalPost(workspace.id, g.name))}
                  >
                    {choose && <Plus className="absolute left-3" />}
                    {article ? "Plan an article" : "New post"}
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
        {disconnected.map((a) => {
          const held = posts.filter(
            (p) =>
              p.workspaceId === workspace.id &&
              (p.delivery?.[a.platform]?.status === "On hold" ||
                (p.status === "On hold" && p.channels.includes(a.platform)))
          )

          return (
            <div className="grid grid-cols-[38px_1fr] gap-4 py-6" key={a.id}>
              <span className="size-[38px] grid place-items-center bg-rose-50 text-rose-800 rounded-lg">
                <Plug size={19} />
              </span>
              <div className="grid gap-3">
                <h3 className="text-[17px] font-semibold">
                  {held.length
                    ? held.length + " " + a.platform + (held.length === 1 ? " post on hold" : " posts on hold")
                    : a.platform + " disconnected"}
                </h3>
                <p className="text-muted-foreground">
                  Reconnect {a.platform} to check publishing times. Posts on other channels can still go live.
                </p>
                {canOpen("11.01", account.session) && (
                  <Button
                    className="mt-5 text-[13px] w-[200px]"
                    variant="outline"
                    onClick={() => {
                      select(workspace.id)
                      go("11.01")
                    }}
                  >
                    Reconnect {a.platform}
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </section>
      <div className="mt-auto flex justify-between pl-10">
        {canOpen("02.11", account.session) && (
          <Button variant="link" onClick={() => go("02.11")}>
            View publishing schedule <ArrowRight />
          </Button>
        )}
        {canManage(account.session) && (
          <Button variant="ghost" onClick={() => go("01.07")}>
            Edit targets
          </Button>
        )}
      </div>
    </>
  )
}
