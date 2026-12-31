import { Alert, AlertTitle } from "@buildkitgg/shadcn/alert"
import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { Popover, PopoverContent, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { Table, TableBody, TableHeader, TableRow, TableHead, TableCell } from "@buildkitgg/shadcn/table"
import { CalendarDays, CircleCheck, TriangleAlert, ArrowRight, MessageCircle } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { slotKey, zoneName } from "../domain/dates"
import { plusDays, localDate, monday } from "../domain/posts"
import { canReschedule, overlappingChannel } from "../domain/scheduling"
import { canOpen } from "../organization/access"
import { Artwork } from "../ui/Artwork"
import { Choice } from "../ui/Choice"
import { Disclosure } from "../ui/Disclosure"
import { Face } from "../ui/Face"
import { Field } from "../ui/Field"
import { Status } from "../ui/Status"
import { DaySchedule, Publishing } from "./DaySchedule"
import { Reschedule } from "./Reschedule"

export function DayPlan({ mode }: { mode: string }) {
  const { data, posts, workspace, go, create, edit, now, draft, account, nameOf, settings } = useOrganization()
  const hourly = mode === "02.06"
  const [moving, setMoving] = useState<string>()
  const times = [...new Set(posts.map((p) => slotKey(p.date, hourly)).filter(Boolean))].sort()
  const [slot, set] = useState(slotKey(draft.date, hourly) || times[0] || "")
  const [day, setDay] = useState(data.preferences.slotDate || localDate(plusDays(now, 1)))
  const [choice, choose] = useState("Write a new post")
  const drafts = posts.filter((p) => p.workspaceId === workspace.id && p.status === "Draft" && !p.date)

  const selected = posts
    .filter((p) => slot && slotKey(p.date, hourly) === slot)
    .sort((a, b) => a.date.localeCompare(b.date))

  const overlap = selected.some((p) => selected.some((other) => overlappingChannel(p, other, data.accounts)))

  if (hourly) {
    return (
      <>
        {slot && (
          <small className="pt-5 pb-3.5">
            {new Date(slot).toLocaleDateString("en-US", { month: "long", day: "numeric" })},{" "}
            {zoneName(new Date(slot), workspaceZone(data.preferences, workspace.id))}
          </small>
        )}
        <div className="-mx-0.5 [&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:h-[25px] [&_[data-slot=badge]>svg]:hidden">
          {selected.map((p) => (
            <section key={p.id} className="grid gap-6 pb-4 pt-4 first:pt-0">
              <Button
                className="grid text-left grid-cols-[128px_1fr] items-start gap-4 w-full h-auto p-0 whitespace-normal"
                variant="ghost"
                onClick={() => edit(p, "02.09")}
                aria-label={"Open post " + p.title}
              >
                <span className="h-[136px]">
                  <Artwork post={p} cover />
                </span>
                <span className="grid justify-items-start gap-5 min-w-0 pt-1">
                  <span className="inline-flex items-center gap-2">
                    <Face name={nameOf(p.workspaceId)} large />
                    <b>{nameOf(p.workspaceId)}</b>
                  </span>
                  <span>{p.title}</span>
                  <span className="flex gap-3 items-center">
                    <Status post={p} />
                    {p.date !== slot && (
                      <small>
                        {new Date(p.date).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                      </small>
                    )}
                  </span>
                </span>
              </Button>
              {canReschedule(p, account.session) && (
                <div className="grid gap-3">
                  <Button
                    variant="outline"
                    className="relative"
                    aria-expanded={moving === p.id}
                    onClick={() => setMoving(moving === p.id ? undefined : p.id)}
                  >
                    <CalendarDays className="absolute left-3" />
                    Change time
                  </Button>
                  <Disclosure open={moving === p.id}>
                    <Reschedule inline posts={[p]} onClose={() => setMoving(undefined)} />
                  </Disclosure>
                </div>
              )}
            </section>
          ))}
        </div>
        {selected.length === 0 && <p>No posts at this time.</p>}
        {selected.length > 1 && (
          <Alert
            className={overlap ? "bg-amber-50 text-amber-900" : "mt-11 bg-secondary border-0 text-secondary-foreground"}
          >
            {overlap ? <TriangleAlert /> : <CircleCheck />}
            <AlertTitle>
              {overlap ? "Some posts share an account this hour." : "These posts go to different accounts."}
            </AlertTitle>
          </Alert>
        )}
      </>
    )
  }

  if (mode === "02.02") {
    const start = monday(new Date(day + "T12:00"))

    const planned = day
      ? posts.filter(
          (p) =>
            p.workspaceId === workspace.id &&
            p.date >= localDate(start) &&
            p.date < localDate(plusDays(start, 7)) &&
            !["Draft", "Changes requested", "On hold"].includes(p.status)
        ).length
      : 0

    const left = Math.max(0, workspace.goal - planned)

    const message = left
      ? (left === 1 ? "One more post" : left + " more posts") +
        " will meet this week’s target of " +
        workspace.goal +
        "."
      : "You’ve met this week’s target of " + workspace.goal + " posts."

    return (
      <>
        <p className="mt-1 text-muted-foreground text-[15px]">
          {workspace.goal && day ? message : "Choose a date for your post."}
        </p>
        <div className="mt-7 [&_input]:h-10 [&_label]:text-[13px]">
          <Field label="Proposed date" value={day} onChange={setDay} type="date" />
        </div>
        <RadioGroup aria-label="Post source" className="mt-5 gap-[38px]" value={choice} onValueChange={choose}>
          {[
            ["Write a new post", "Start with a caption or a longer article."],
            [
              "Use a draft",
              drafts.length
                ? "Choose from " + drafts.length + " unscheduled " + (drafts.length === 1 ? "draft." : "drafts.")
                : "No unscheduled drafts."
            ],
            ["Ask for ideas", "Use the brand voice and recent posts."]
          ].map(([title, body]) => (
            <Label key={title} className="items-start gap-3">
              <RadioGroupItem
                value={title}
                className="mt-1 size-[18px]"
                disabled={title === "Use a draft" && !drafts.length}
              />
              <span className="grid gap-1.5 text-[15px]">
                <b className="font-semibold">{title}</b>
                <small className="font-normal text-[13px]">{body}</small>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {choice === "Use a draft" &&
          drafts.map((p) => (
            <Button key={p.id} variant="outline" disabled={!day} onClick={() => edit({ ...p, date: day + "T09:00" })}>
              {p.title}
            </Button>
          ))}
        <div className="flex gap-3 justify-end mt-auto border-t pt-5 [&_button]:text-[13px]">
          <Button variant="outline" className="w-[86px]" onClick={() => go("02.01")}>
            Cancel
          </Button>
          {choice !== "Use a draft" && (
            <Button
              className="w-40"
              disabled={!day}
              onClick={() => {
                if (choice === "Ask for ideas") {
                  settings("slotDate", day)
                  go("02.03")
                } else {
                  create("Social", day)
                }
              }}
            >
              {choice === "Ask for ideas" ? "Browse ideas" : "Start writing"}
            </Button>
          )}
        </div>
      </>
    )
  }

  if (mode === "02.15") {
    return <DaySchedule initialDay={slot.slice(0, 10) || localDate(now)} />
  }

  const waiting = selected.filter((post) => post.status === "In review")
  const workspaces = new Set(selected.map((post) => post.workspaceId)).size

  return (
    <section className="flex flex-col gap-3 min-w-0 grow">
      <div className="grid gap-2 pt-6 pb-[19px] justify-items-start">
        <Popover>
          <PopoverTrigger
            render={
              <Button variant="ghost" className="text-2xl font-semibold px-0" aria-description="Choose time slot" />
            }
          >
            {slot
              ? new Date(slot).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
              : "Posts at this time"}
          </PopoverTrigger>
          <PopoverContent align="start">
            <Choice label="Time slot" value={slot} options={times} onChange={set} />
          </PopoverContent>
        </Popover>
        <p className="text-muted-foreground">
          {slot &&
            new Date(slot).toLocaleTimeString("en-US", {
              hour: "numeric",
              minute: slot.endsWith(":00") ? undefined : "2-digit"
            }) +
              " " +
              zoneName(new Date(slot), workspaceZone(data.preferences, workspace.id)) +
              ", "}
          {selected.length} {selected.length === 1 ? "post" : "posts"} across {workspaces}{" "}
          {workspaces === 1 ? "workspace" : "workspaces"}
        </p>
      </div>
      {selected.length > 1 && (
        <Alert
          className={
            overlap
              ? "bg-amber-50 text-amber-900"
              : "bg-secondary text-secondary-foreground h-[46px] border-0 [&_[data-slot=alert-title]]:text-[13px]"
          }
        >
          {overlap ? <TriangleAlert /> : <CircleCheck />}
          <AlertTitle>
            {overlap
              ? "Some posts share an account. Check their publishing times."
              : "These posts use different accounts. No time changes are needed."}
          </AlertTitle>
        </Alert>
      )}
      <Table className="table-fixed [&_td]:px-0 [&_th]:px-0 [&_b]:font-medium [&_button]:text-[13px] [&_button]:shadow-none [&_[data-slot=badge]]:rounded-md">
        <TableHeader>
          <TableRow className="[&_th]:h-[49px] [&_th]:text-[11px] [&_th]:tracking-wider [&_th]:uppercase [&_th]:text-muted-foreground">
            <TableHead className="w-[33.7%]">Workspace</TableHead>
            <TableHead className="w-[34%]">Post</TableHead>
            <TableHead className="w-[17%]">Publishing</TableHead>
            <TableHead>
              <span className="sr-only">Post actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {selected.map((p) => (
            <TableRow className="h-[77px]" key={p.id}>
              <TableCell>
                <div className="flex gap-2.5 items-center">
                  <Face name={nameOf(p.workspaceId)} large />
                  <b className="truncate">{nameOf(p.workspaceId)}</b>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex gap-3 items-center">
                  <span className="size-[37px] shrink-0 [&>span]:bg-secondary [&>span]:ring-0 [&>span]:text-primary">
                    <Artwork post={p} cover />
                  </span>
                  <b className="truncate">{p.title}</b>
                </div>
              </TableCell>
              <TableCell>
                <Publishing post={p} />
              </TableCell>
              <TableCell>
                <Button
                  className="w-full relative"
                  variant="outline"
                  aria-label={"Open " + p.title}
                  onClick={() => edit(p, "02.09")}
                >
                  <ArrowRight className="absolute left-3" />
                  Open
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {!selected.length && (
            <TableRow>
              <TableCell colSpan={4}>No posts at this time.</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {waiting.length > 0 && (
        <footer className="flex items-center gap-3 mt-auto">
          <small className="grow">
            {waiting.length === 1 ? "1 post still needs" : waiting.length + " posts still need"} approval before
            publishing.
          </small>
          {canOpen("07.02", account.session) && (
            <Button className="min-w-[148px]" onClick={() => edit(waiting[0], "07.02")}>
              <MessageCircle />
              Review {waiting.length}
            </Button>
          )}
        </footer>
      )}
    </section>
  )
}
