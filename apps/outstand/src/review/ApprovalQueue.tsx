import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader, CardTitle } from "@buildkitgg/shadcn/card"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from "@buildkitgg/shadcn/dropdown-menu"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { ArrowRight, CircleCheck, Ellipsis, Link, ListChecks, Settings2, MessageSquare } from "lucide-react"
import { useState } from "react"
import { inQueue } from "../application/reviewQueue"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { Artwork } from "../ui/Artwork"
import { EmptyState } from "../ui/EmptyState"
import { Face } from "../ui/Face"
import { Status, statusColor } from "../ui/Status"
import { WorkspacePicker } from "../ui/WorkspacePicker"
import { reviewDate, queueLabel } from "./reviewState"

const queues = ["In review", "With clients", "Changes requested", "Approved", "Scheduled"]

export function ApprovalQueue() {
  const { queries, nameOf, go, edit, open, select, data } = useOrganization()
  const [filter, setFilter] = useState("In review")
  const waiting = queries.approvals("In review").length

  const posts = inQueue(queries.posts, filter).toSorted(
    (a, b) =>
      (a.reviewBy || "9999").localeCompare(b.reviewBy || "9999") || (a.date || "9999").localeCompare(b.date || "9999")
  )

  return (
    <>
      <div className="flex items-start gap-3 pt-3 [&_select]:w-[210px] [&_select]:h-10">
        <div className="grow">
          <h1>Approvals</h1>
          <output className="block mt-2 text-muted-foreground">
            {waiting === 1 ? "1 post needs" : waiting + " posts need"} your review
          </output>
        </div>
        <WorkspacePicker all />
      </div>
      <div className="flex items-center gap-4 pt-2 border-b pb-2">
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList
            variant="line"
            aria-label="Approval queues"
            className="w-full gap-1 min-[1150px]:gap-6 min-[1281px]:gap-[54px]"
          >
            {queues.map((status) => (
              <TabsTrigger
                className="px-0 min-w-[126px] flex-none justify-start after:bg-primary data-active:text-primary"
                value={status}
                key={status}
              >
                {queueLabel(status)} <span className="tabular-nums">({inQueue(queries.posts, status).length})</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button className="ml-auto" size="icon-sm" variant="ghost" aria-label="Approval options" />}
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => go("13.05")}>
              <Settings2 /> Workflow
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!waiting} onClick={() => go("07.10")}>
              <ListChecks /> Review in bulk
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => go("06.07")}>
              <Link /> Shared links
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div key={filter} className="motion-safe:animate-reveal space-y-[22px] pt-4">
        {posts.map((p) => {
          const workspaceName = nameOf(p.workspaceId)

          return (
            <Card key={p.id} className="gap-4 pt-[18px] pb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-[14px]">
                  <Face name={workspaceName} large />
                  {workspaceName}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className="grid grid-cols-[minmax(0,2.75fr)_minmax(0,1fr)_120px_104px_140px] gap-4 items-center pr-3"
                  key={p.id}
                >
                  <div className="flex items-center gap-5 min-w-0">
                    <div className="size-16 shrink-0">
                      <Artwork post={p} cover />
                    </div>
                    <div className="grid min-w-0 gap-2">
                      <h3 className="truncate text-lg font-bold">{p.title}</h3>
                      <small>
                        {p.date
                          ? new Date(p.date).toLocaleString("en-US", {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit"
                            })
                          : "Unscheduled"}
                      </small>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 min-w-0 -mt-2">
                    <span className="flex gap-1 flex-wrap" title={p.channels.join(", ")}>
                      {p.channels.map((channel) => (
                        <ChannelMark key={channel} channel={channel} />
                      ))}
                    </span>
                    {!!p.notes.length && (
                      <span className="inline-flex gap-1 items-center text-muted-foreground">
                        <MessageSquare size={14} />
                        {p.notes.length}
                      </span>
                    )}
                  </div>
                  {p.status === "In review" ? (
                    <Badge variant="secondary" className={statusColor[p.status] + " rounded-md w-full h-[25px] -mt-2"}>
                      Internal review
                    </Badge>
                  ) : (
                    <Status post={p} />
                  )}
                  <div className="grid gap-2 self-start">
                    {p.reviewBy && <small>Review by</small>}
                    <small
                      className={
                        p.reviewBy ? "font-semibold first-letter:uppercase text-foreground text-[13px]" : undefined
                      }
                    >
                      {reviewDate(p)}
                    </small>
                  </div>
                  <Button
                    className="text-[13px] -mt-2"
                    variant={filter === "In review" ? "default" : "outline"}
                    onClick={() => edit(p, "07.02")}
                    aria-label={(filter === "In review" ? "Review " : "View ") + p.title}
                  >
                    <ArrowRight />
                    <span className="grow">{filter === "In review" ? "Review" : "View post"}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
        {!posts.length && (
          <EmptyState
            icon={CircleCheck}
            title={filter === "In review" ? "You’re caught up" : "No posts in this queue"}
            description={
              filter === "In review"
                ? "Posts you send for review will appear here."
                : "Try another approval status or check the planner."
            }
            action={data.selected ? "Show all workspaces" : "New post"}
            onClick={() => (data.selected ? select("") : open("format"))}
          />
        )}
      </div>
    </>
  )
}
