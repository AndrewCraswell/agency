import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader } from "@buildkitgg/shadcn/card"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from "@buildkitgg/shadcn/dropdown-menu"
import { Ellipsis, CalendarDays, Pencil, ArrowRight } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { Preview } from "../compose/Preview"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { canReschedule } from "../domain/scheduling"
import { ResultPages } from "../ui/ResultPages"
import { Status } from "../ui/Status"
import { useSurface } from "../ui/useSurface"
import { Reschedule } from "./Reschedule"

export function Feed({ posts, dense, platform }: { posts: Post[]; dense: boolean; platform: string }) {
  const { edit, account, data, nameOf } = useOrganization()
  const [pendingMove, setMoving] = useState<Post>()
  const { item: moving, visibility } = useSurface(pendingMove)
  const all = platform === "All channels"

  return (
    <div
      className={
        dense ? "grid grid-cols-3 min-[1320px]:grid-cols-4 gap-4" : "grid grid-cols-3 gap-[19px] min-[1320px]:pr-0.5"
      }
    >
      {moving && <Reschedule visibility={visibility} posts={[moving]} onClose={() => setMoving(undefined)} />}
      <ResultPages items={posts} label="Feed pages">
        {(page) =>
          page.map((p) => {
            const editable = canEditPost(account.session, p.status)

            return (
              <section
                key={p.id}
                className={
                  "min-w-0 [&_img]:rounded-none " +
                  (p.asset
                    ? "space-y-4 [&_[data-slot=card-content]]:px-4 [&_[data-slot=card-header]]:px-4"
                    : "space-y-[17px] [&_[data-slot=card-header]_img]:size-5 [&_[data-slot=card-content]>p]:text-[15px] [&_[data-slot=card-content]>p]:leading-5")
                }
              >
                <div className="flex items-center gap-4 min-[1281px]:gap-8 [&_[data-slot=badge]]:h-[25px] [&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:min-w-20 [&_[data-slot=badge]>svg]:hidden">
                  <Status post={p} />
                  <time
                    className="text-muted-foreground text-[13px]"
                    dateTime={p.date}
                    title={new Date(p.date).toLocaleString("en-US")}
                  >
                    {new Date(p.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                  </time>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          className="ml-auto mr-2"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={"Actions for " + p.title}
                        />
                      }
                    >
                      <Ellipsis />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-40">
                      <DropdownMenuItem onClick={() => edit(p, "02.09")}>
                        <ArrowRight />
                        View details
                      </DropdownMenuItem>
                      {editable && (
                        <DropdownMenuItem onClick={() => edit(p)}>
                          <Pencil />
                          Edit post
                        </DropdownMenuItem>
                      )}
                      {canReschedule(p, account.session) && (
                        <DropdownMenuItem onClick={() => setMoving(p)}>
                          <CalendarDays />
                          Change time
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <Preview layout={p.asset ? "feed" : "client"} post={p} channel={all ? undefined : platform} />
                {!p.asset &&
                  all &&
                  p.channels.slice(1).map((c) => (
                    <div key={c} className="grid gap-4 pt-3">
                      <b>{c}</b>
                      <Card className="gap-5 py-4 min-h-[192px]">
                        <CardHeader className="px-[18px] flex items-center gap-3">
                          <ChannelMark channel={c} />
                          <strong>
                            {data.accounts.find((a) => a.workspaceId === p.workspaceId && a.platform === c)?.name ??
                              nameOf(p.workspaceId)}
                          </strong>
                        </CardHeader>
                        <CardContent className="px-[18px] whitespace-pre-line text-[15px] leading-5 break-words">
                          {p.variants[c] ?? p.body}
                        </CardContent>
                      </Card>
                    </div>
                  ))}
              </section>
            )
          })
        }
      </ResultPages>
    </div>
  )
}
