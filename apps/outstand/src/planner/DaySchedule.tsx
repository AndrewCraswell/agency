import { usePreference } from "@buildkitgg/react-preferences"
import { Alert, AlertTitle } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverTrigger, PopoverContent } from "@buildkitgg/shadcn/popover"
import { Table, TableBody, TableCell, TableHeader, TableHead, TableRow } from "@buildkitgg/shadcn/table"
import { ArrowLeft, MessageCircle, Plus } from "lucide-react"
import { useState } from "react"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import type { Post } from "../domain/model"
import { monday } from "../domain/posts"
import { canOpen } from "../organization/access"
import { Artwork } from "../ui/Artwork"
import { Field } from "../ui/Field"
import { Channels } from "./Channels"
import { prefs } from "./viewPreference"

function postTime(date: string) {
  return new Date(date).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: date.endsWith(":00") ? undefined : "2-digit"
  })
}

function attention(posts: Post[]) {
  const changes = posts.filter((p) => p.status === "Changes requested")
  const waiting = posts.filter((p) => p.status === "In review").length
  const messages = []

  if (changes.length === 1) {
    messages.push("The " + postTime(changes[0].date) + " post needs changes.")
  } else if (changes.length) {
    messages.push(changes.length + " posts need changes.")
  }

  if (waiting) {
    const count = waiting === 1 ? "1 post is" : waiting + " posts are"
    messages.push(count + " waiting for approval.")
  }

  return messages.join(" ")
}

function Approval({ post }: { post: Post }) {
  if (post.status === "Changes requested") {
    return (
      <Badge variant="secondary" className="h-[25px] bg-red-50 text-red-800">
        Changes
      </Badge>
    )
  }

  if (post.status === "In review" || (post.status === "Approved" && post.clientReview?.length)) {
    return (
      <Badge variant="secondary" className="h-[25px] bg-amber-100/70 text-amber-800">
        In review
      </Badge>
    )
  }

  if (post.status === "Approved" || post.approvals?.some((a) => a.revision === post.revision)) {
    return (
      <Badge className="h-[25px]" variant="secondary">
        Approved
      </Badge>
    )
  }

  return <small>{post.status === "Draft" ? "Not sent" : "Not recorded"}</small>
}

export function Publishing({ post }: { post: Post }) {
  if (post.status === "Scheduled") {
    return (
      <Badge variant="secondary" className="h-[25px] bg-indigo-50 text-indigo-800">
        Scheduled
      </Badge>
    )
  }

  if (post.status === "Published") {
    return (
      <Badge variant="secondary" className="h-[25px]">
        Published
      </Badge>
    )
  }

  if (["In review", "Changes requested", "On hold"].includes(post.status) || post.clientReview?.length) {
    return (
      <Badge variant="secondary" className="h-[25px] bg-amber-100/70 text-amber-800">
        On hold
      </Badge>
    )
  }

  return <small>Unscheduled</small>
}

function DayAction({ post }: { post: Post }) {
  const { edit, account } = useOrganization()
  const editable = canEditPost(account.session, post.status)
  const review = post.status === "In review" && canOpen("07.02", account.session)
  const draft = editable && (post.status === "Draft" || post.status === "Changes requested")
  const schedule = editable && canOpen("06.01", account.session) && post.status !== "Published"

  if (review || draft) {
    return (
      <Button
        className="w-[155px] max-w-full"
        variant="secondary"
        onClick={() => edit(post, review ? "07.02" : undefined)}
      >
        {review ? "Review" : "Edit draft"}
      </Button>
    )
  }

  return (
    <Button className="w-[155px] max-w-full" variant="outline" onClick={() => edit(post, schedule ? "06.01" : "02.09")}>
      {schedule ? "Change time" : "Open post"}
    </Button>
  )
}

export function DaySchedule({ initialDay }: { initialDay: string }) {
  const { data, posts, workspace, go, create, edit, now, changeWeek } = useOrganization()
  const [, setView] = usePreference(prefs, "view")
  const [day, setDay] = useState(initialDay)
  const date = new Date(day + "T12:00")

  const entries = posts
    .filter((p) => p.workspaceId === workspace.id && p.date.startsWith(day))
    .sort((a, b) => a.date.localeCompare(b.date))

  const notice = attention(entries)

  const zone = zoneName(date, workspaceZone(data.preferences, workspace.id))

  function backToWeek() {
    const delta = monday(date).getTime() - monday(now).getTime()
    changeWeek(Math.round(delta / (7 * 86400000)))
    setView("Week")
    go("02.01")
  }

  return (
    <div className="grid gap-7 pt-3 min-w-0">
      <header className="flex gap-3 items-start min-h-[76px]">
        <div className="grow space-y-1.5">
          <h1>
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    variant="ghost"
                    className="px-0 h-10 text-[29px] font-semibold tracking-tight"
                    aria-description="Choose day"
                  />
                }
              >
                {date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              </PopoverTrigger>
              <PopoverContent align="start">
                <Field
                  type="date"
                  label="Day"
                  value={day}
                  onChange={(value) => {
                    if (value) {
                      setDay(value)
                    }
                  }}
                />
              </PopoverContent>
            </Popover>
          </h1>
          <p className="text-muted-foreground">
            {entries.length} {entries.length === 1 ? "post" : "posts"} for {workspace.name}
            {zone && " in " + zone}
          </p>
        </div>
        <Button className="w-[163px] mt-0.5" variant="outline" onClick={backToWeek}>
          <ArrowLeft />
          Back to week
        </Button>
        <Button className="w-40 mt-0.5" onClick={() => create("Social", day, workspace.id)}>
          <Plus />
          New post
        </Button>
      </header>
      {notice && (
        <Alert className="h-[46px] border-0 bg-amber-100/70 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <MessageCircle />
          <AlertTitle className="text-[13px]">{notice}</AlertTitle>
        </Alert>
      )}
      <Table className="table-fixed min-w-[850px] [&_td]:px-3 [&_th]:px-3">
        <TableHeader>
          <TableRow className="bg-muted [&_th]:text-muted-foreground [&_th]:h-11 [&_th]:text-[13px]">
            <TableHead className="w-[10.67%]">Time</TableHead>
            <TableHead className="w-[25.7%]">Post</TableHead>
            <TableHead className="w-[14.6%]">Channels</TableHead>
            <TableHead className="w-[14.86%]">Approval</TableHead>
            <TableHead className="w-[15.56%]">Publishing</TableHead>
            <TableHead>
              <span className="sr-only">Post actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((post) => (
            <TableRow className="h-[81px]" key={post.id}>
              <TableCell className="font-medium">{postTime(post.date)}</TableCell>
              <TableCell>
                <Button className="max-w-full h-auto gap-2.5 px-0" variant="ghost" onClick={() => edit(post, "02.09")}>
                  <span className="shrink-0 size-[42px]">
                    <Artwork post={post} cover />
                  </span>
                  <span className="truncate">{post.title}</span>
                </Button>
              </TableCell>
              <TableCell>
                {post.format === "Article" ? post.channels.join(", ") : <Channels names={post.channels} limit={4} />}
              </TableCell>
              <TableCell>
                <Approval post={post} />
              </TableCell>
              <TableCell>
                <Publishing post={post} />
              </TableCell>
              <TableCell>
                <DayAction post={post} />
              </TableCell>
            </TableRow>
          ))}
          {!entries.length && (
            <TableRow>
              <TableCell colSpan={6} className="h-20 text-center text-muted-foreground">
                No posts planned for this day.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
