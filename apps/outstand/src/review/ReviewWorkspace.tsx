import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Kbd } from "@buildkitgg/shadcn/kbd"
import { Progress } from "@buildkitgg/shadcn/progress"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  ShieldCheck,
  Send,
  MessageCircle,
  Settings2,
  ChevronLeft,
  ChevronRight,
  History,
  ArrowRight,
  Check,
  Layers
} from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { workspaceQueue, workspaceChannels, reviewQueue } from "../application/reviewQueue"
import { ChannelMark } from "../compose/ChannelMark"
import { Preview } from "../compose/Preview"
import { useOrganization } from "../context"
import { scheduleInstant, workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import type { Post } from "../domain/model"
import { firstComment } from "../domain/posts"
import { AccountFilter } from "../planner/AccountFilter"
import { Artwork } from "../ui/Artwork"
import { When } from "../ui/When"
import { ActionBar } from "./ActionBar"
import { BulkReview } from "./BulkReview"
import { CaptionComparison } from "./CaptionComparison"
import { ReviewComments } from "./ReviewComments"
import { changedExcerpt, queueLabel, reviewDate } from "./reviewState"
import { SignOff } from "./SignOff"

function nextStep(post: Post) {
  if (post.status === "Scheduled") {
    return "Check your posting time in the planner."
  }

  if (post.status === "Changes requested") {
    return "Update the post and request a new review."
  }

  if (post.clientReview?.length) {
    return "Your client reviews " + new Intl.ListFormat("en").format(workspaceChannels(post)) + "."
  }

  return post.scheduleAfterApproval && post.date
    ? "The post goes on the calendar if its time is available."
    : "Schedule this post after approval."
}

type ReviewWorkspaceProps = { clientView?: boolean; initialChannel?: string }

export function ReviewWorkspace({ clientView = false, initialChannel = "" }: ReviewWorkspaceProps) {
  const { draft, go, edit, id, requested, data, queries, account, workspace } = useOrganization()
  const [seen, setSeen] = useState<string[]>([])
  const [tab, setTab] = useState(id === "07.13" ? "Facebook" : initialChannel)

  const [filter, setFilter] = useState<string>(
    draft.status === "Approved" && draft.clientReview?.length ? "With clients" : draft.status
  )

  const shared = account.session?.access === "Reviewer"
  const selected = queries.posts.find((p) => p.id === draft.id) ?? draft

  const [accountId, setAccountId] = useState("")
  const reviews = reviewQueue(queries.posts, clientView ? [] : data.accounts, filter, accountId)
  const queue = clientView ? workspaceQueue(queries.posts, shared ? workspace.id : selected.workspaceId) : reviews.items

  const post = shared ? (queue.find((p) => p.id === draft.id) ?? queue[0]) : selected

  if (clientView && !shared && !queue.some((item) => item.id === post.id)) {
    queue.push(post)
  }

  const index = queue.findIndex((q) => q.id === post.id)
  const channels = clientView ? workspaceChannels(post) : post.channels
  const active = channels.includes(tab) ? tab : channels[0]
  const first = channels.filter((c) => firstComment(post, c))
  const viewed = channels.filter((c) => c === active || seen.includes(post.id + "/" + post.revision + "/" + c))
  const textReview = clientView && post.format === "Text"

  const previewWidth = clientView
    ? "max-w-[422px]"
    : "max-w-[342px] min-[1150px]:max-w-[386px] min-[1281px]:max-w-[424px]"

  const timeZone = workspaceZone(data.preferences, post.workspaceId)
  const instant = scheduleInstant(post.date, timeZone)
  const scheduled = instant !== undefined && Number.isFinite(instant) ? new Date(instant) : undefined
  const approved = shared || account.demo ? post.previousApproval?.[active] : undefined
  const priorBody = post.history[0]?.variants[active] ?? post.history[0]?.body
  const previous = clientView ? approved?.caption : priorBody
  const current = post.variants[active] ?? post.body
  const approvalPage = ["16.01", "16.02"].includes(requested) ? requested : "07.02"
  const destination = clientView ? "07.08" : approvalPage
  const hasNotes = post.history.length > 0 || channels.some((c) => post.variants[c] !== undefined) || first.length > 0
  const step = post.status === "In review" ? "After you approve" : "Next steps"
  const title = clientView ? "For your review" : "Your queue"

  const reviewPanel = useRef<HTMLDivElement>(null)

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.repeat ||
      !(event.target instanceof HTMLElement) ||
      event.target.closest("input,textarea,select,[contenteditable=true],[role=dialog]")
    ) {
      return
    }

    const key = event.key.toLowerCase()

    if (key === "j" || key === "k") {
      const position = index + (key === "j" ? 1 : -1)
      const next = queue[position]

      if (next) {
        event.preventDefault()
        reviewPanel.current?.querySelectorAll<HTMLButtonElement>("nav button")[position]?.focus()
        edit(next, destination)
      }
    }

    if (key === "a" || key === "r") {
      const action = reviewPanel.current?.querySelector<HTMLButtonElement>(
        key === "a" ? "[data-approve]" : "[data-request]"
      )

      if (action && !action.disabled) {
        event.preventDefault()
        action.focus()
      }
    }
  })

  useEffect(() => {
    const area = reviewPanel.current

    if (!area) {
      return
    }

    const handle = (event: KeyboardEvent) => shortcut(event)
    area.addEventListener("keydown", handle)

    return () => area.removeEventListener("keydown", handle)
  }, [clientView])

  return (
    <>
      {!clientView && (
        <div className="flex gap-2 items-center flex-wrap min-[1281px]:-mx-5 min-[1281px]:-mt-1.5 min-[1281px]:mb-[10px] max-[1281px]:mb-[10px] max-[1281px]:px-1 [&_button]:text-[13px] [&_button]:font-semibold">
          <Tabs
            className="w-full min-[960px]:max-[1281px]:w-[clamp(560px,calc(100%_-_290px),692px)] min-[1281px]:w-auto"
            value={filter}
            onValueChange={(value) => {
              const next = reviews.byStatus(value)[0]

              if (next) {
                setFilter(value)
                edit(next, destination)
              }
            }}
          >
            <TabsList
              aria-label="Approval status"
              className="w-full min-[1281px]:w-[min(calc(100vw-606px),692px)] bg-[#ebf1ef] dark:bg-muted [&_button:not([data-active])]:font-medium max-md:h-auto max-md:flex-wrap"
            >
              {(["In review", "With clients", "Changes requested", "Approved"] as const).map((status) => {
                const count = reviews.byStatus(status).length

                return (
                  <TabsTrigger key={status} disabled={!count} value={status}>
                    {queueLabel(status)} {status !== filter && count > 0 && count}
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </Tabs>
          <div className="grow" />
          <AccountFilter
            compact
            accounts={reviews.available}
            value={reviews.selectedAccount?.id ?? ""}
            onChange={(value) => {
              setAccountId(value)
              const next = reviews.nextForAccount(value, post)

              if (next && next !== post) {
                edit(next, destination)
              }
            }}
          />
          <Button variant="outline" className="w-[100px]" onClick={() => go("13.05")}>
            <Settings2 />
            Workflow
          </Button>
        </div>
      )}
      <div
        ref={reviewPanel}
        className={
          "grid border-t " +
          (clientView
            ? "grid-cols-[22.85%_minmax(0,1fr)_max(274px,24.2%)] grid-rows-[minmax(96px,auto)_1fr] max-lg:grid-cols-[minmax(0,1fr)] max-lg:[&>aside:first-child]:row-span-1 max-lg:[&>aside:first-child]:p-4 max-lg:[&>aside:first-child]:border-r-0 max-lg:[&>aside:last-child]:border-0 min-h-[calc(100svh-80px)]"
            : "min-[1281px]:-mx-5 min-[1281px]:min-h-[calc(100svh-122px)] min-[1281px]:grid-rows-[minmax(78px,auto)_1fr] min-[1281px]:grid-cols-[minmax(13rem,24.7%)_minmax(0,1fr)_minmax(16rem,27.5%)] min-[1150px]:max-[1281px]:grid-cols-[21.95%_minmax(0,1fr)_25.1%] min-[960px]:max-[1149px]:grid-cols-[24.2%_minmax(0,1fr)_29.1%] max-[960px]:grid-cols-1 max-[960px]:[&>aside:first-child]:row-span-1 max-[960px]:[&>aside:first-child]:max-h-72 max-[960px]:[&>aside:first-child]:overflow-auto max-[1281px]:grid-rows-[minmax(78px,auto)_1fr] max-[1281px]:mx-1 max-[1281px]:min-h-[calc(100svh-114px)]")
        }
      >
        <aside
          className={"min-w-0 row-span-2 flex flex-col gap-3 border-r pr-4 " + (clientView ? "pt-[18px]" : "pt-2.5")}
        >
          <div>
            <h2 className={clientView ? "text-lg font-bold" : "text-[17px] font-bold"}>{title}</h2>
            <small className="font-medium text-primary">
              {queue.length} {queue.length === 1 ? "post" : "posts"}{" "}
              {clientView || filter === "In review" ? "left to review" : "in this queue"}
            </small>
            {queue.length > 0 && (
              <Progress
                className={clientView ? "h-1 mt-2.5" : "h-1 mt-2.5 max-[1149px]:mt-[13px]"}
                aria-label="Position in review queue"
                value={(100 * (index + 1)) / queue.length}
              />
            )}
          </div>
          <nav
            aria-label="Posts to review"
            aria-keyshortcuts="J K"
            className={
              "grid grid-cols-1 min-w-0 overflow-y-auto " +
              (clientView
                ? "gap-[11px] pt-[15px] pb-2 -ml-[11px] -mr-[7px] max-h-[38svh] max-lg:max-h-44 max-lg:shrink-0"
                : "gap-1.5 max-h-[293px] min-[1281px]:-mx-2 max-[1281px]:max-h-[246px] max-[1149px]:max-h-[244px] max-[1149px]:gap-[5px] max-[1149px]:-mt-px max-[1281px]:-mx-2")
            }
          >
            {queue.map((q) => (
              <Button
                key={q.id}
                className={
                  clientView
                    ? "justify-start text-left min-h-[88px] h-auto gap-[13px] px-[9px] items-start pt-[9px] text-foreground motion-safe:transition-colors"
                    : "justify-start text-left h-[78px] min-[1150px]:max-[1281px]:px-[9px] max-[1149px]:pt-2 max-[1149px]:text-[13px] min-[1281px]:h-[91px] gap-2.5 px-2 items-start pt-2.5 text-foreground"
                }
                variant={q.id === post.id ? "secondary" : "ghost"}
                aria-current={q.id === post.id}
                onClick={() => edit(q, destination)}
              >
                <span
                  className={
                    clientView
                      ? "w-[47px] h-[52px] shrink-0"
                      : "w-[44px] max-[1149px]:w-[37px] h-12 shrink-0 [&>span]:bg-secondary [&>span]:text-primary [&>span]:ring-0"
                  }
                >
                  <Artwork post={q} cover />
                </span>
                <span className="grid gap-1.5 min-w-0 flex-1 max-[1281px]:gap-1">
                  <span className="truncate font-semibold">{q.title}</span>
                  <small
                    className={
                      q.reviewBy && reviewDate(q).startsWith("today") ? "text-amber-800 dark:text-amber-300" : undefined
                    }
                  >
                    {q.reviewBy ? "Due " + reviewDate(q) : <When post={q} />}
                  </small>
                  <span className="flex gap-1 flex-wrap [&>span]:size-4 [&_img]:size-3.5">
                    {(clientView ? workspaceChannels(q) : q.channels).map((c) => (
                      <ChannelMark channel={c} key={c} />
                    ))}
                    {!clientView && !!q.comments?.length && (
                      <small className="ml-auto flex gap-1 items-center max-[1149px]:hidden">
                        <MessageCircle className="size-3.5" />
                        {q.comments.length}
                      </small>
                    )}
                  </span>
                </span>
              </Button>
            ))}
          </nav>
          <div
            className={
              "rounded-xl bg-muted p-3.5 space-y-2 " +
              (clientView
                ? "min-h-[106px] -ml-0.5 mr-1"
                : "max-[1281px]:p-3 text-[13px] max-[1281px]:text-xs space-y-1 min-[1150px]:max-[1281px]:mt-0.5 max-[1149px]:min-h-[102px]")
            }
          >
            <h3 className="flex items-center gap-2">
              {clientView ? <ShieldCheck className="size-4 text-primary" /> : <Send className="size-4 text-primary" />}
              {clientView ? "Your approval covers" : step}
            </h3>
            {clientView ? (
              <strong className="block text-primary">
                {new Intl.ListFormat("en").format(channels) + ", version " + post.revision}
              </strong>
            ) : (
              <p>{nextStep(post)}</p>
            )}
            {clientView && first.length > 0 && (
              <small className="block">Includes the first comment on {new Intl.ListFormat("en").format(first)}.</small>
            )}
            {clientView && !first.length && previous !== undefined && previous !== current && (
              <small className="block">The caption changed in this version.</small>
            )}
            {!!post.clientReview?.length && !clientView && (
              <p className="text-muted-foreground">Scheduling stays on hold.</p>
            )}
          </div>
          {clientView && (
            <div className="grid gap-2 pt-4">
              <h3>After approval</h3>
              <p>
                {post.scheduleAfterApproval && post.date
                  ? "After final approval, the post goes on the calendar if the time is still available."
                  : "Your organization schedules the approved version separately."}
              </p>
              <CaptionComparison key={post.id + "/" + post.revision} post={post} active={active} channels={channels} />
            </div>
          )}
          {clientView && queue.length > 1 && <BulkReview queue={queue} />}
          {!clientView && (
            <div className="grid gap-3 grow">
              {hasNotes && (
                <div className="border-t pt-5 space-y-2 max-[1281px]:border-0 max-[1281px]:pt-0 max-[1281px]:text-xs max-[1281px]:-mt-1">
                  <h3 className="max-[1281px]:hidden">What changed</h3>
                  <p className="text-muted-foreground leading-[19px] max-[1281px]:leading-4">
                    {channels.some((c) => post.variants[c] !== undefined)
                      ? "Custom captions for " +
                        new Intl.ListFormat("en").format(channels.filter((c) => post.variants[c] !== undefined)) +
                        "."
                      : "Review the updated caption."}{" "}
                    {first.length ? "First comment on " + new Intl.ListFormat("en").format(first) + "." : ""}
                  </p>
                </div>
              )}
              <div className="grid gap-5 content-end self-end pb-[34px] max-[1281px]:pb-9 max-[1149px]:pb-10 [&_button]:font-semibold">
                <Button
                  variant="outline"
                  className="relative text-[13px] [&>svg]:absolute [&>svg]:left-3"
                  onClick={() => edit(post, "07.04")}
                >
                  <History />
                  Compare versions
                </Button>
                <div
                  className="flex gap-1.5 items-center text-xs text-muted-foreground max-[1281px]:text-[11px] max-[1281px]:gap-1 max-[1281px]:[&_kbd]:min-w-0 max-[1281px]:[&_kbd]:bg-transparent max-[1281px]:[&_kbd]:p-0"
                  aria-label="Review shortcuts"
                >
                  <Kbd>J</Kbd>
                  <Kbd>K</Kbd> Move <Kbd>A</Kbd> Approve <Kbd>R</Kbd> Request
                </div>
                <Button
                  variant="outline"
                  className="relative text-[13px] [&>svg]:absolute [&>svg]:left-3"
                  onClick={() => go("07.10")}
                >
                  <Layers />
                  Review in bulk
                </Button>
              </div>
            </div>
          )}
        </aside>
        <div
          className={
            "col-span-2 flex flex-wrap gap-3 items-center py-2 border-b " +
            (clientView
              ? "min-h-24 pb-5 gap-3 pl-[23px] pr-1.5 max-lg:col-span-1 max-lg:px-4 max-sm:[&_button]:max-w-full"
              : "pl-[15px] pr-0.5 max-[1281px]:pb-3 max-[1281px]:pl-4 max-[1281px]:[&_button]:shadow-none [&_button]:font-semibold")
          }
        >
          <div className="grow min-w-0 wrap-anywhere">
            <h2
              aria-live="polite"
              className={
                clientView
                  ? "text-[21px] leading-[29px] font-semibold mb-1"
                  : "text-[19px] max-[1149px]:text-[17px] font-bold mb-1 min-[1150px]:max-[1281px]:mb-1.5"
              }
            >
              {post.title}
            </h2>
            <small className={clientView ? "text-[14px]" : "max-[1149px]:text-[11px]"}>
              {scheduled ? (
                <>
                  {scheduled.toLocaleDateString("en-US", {
                    timeZone,
                    weekday: clientView ? "short" : undefined,
                    month: "short",
                    day: "numeric"
                  })}{" "}
                  at{" "}
                  {scheduled
                    .toLocaleTimeString("en-US", {
                      hour: "numeric",
                      timeZone,
                      minute: "2-digit"
                    })
                    .replace(":00 ", " ")}
                  {" " + zoneName(scheduled, timeZone).replace(/ Time$/, "")}
                </>
              ) : (
                "Unscheduled"
              )}
              {!clientView && channels.length > 1 && (
                <span className="ml-3 max-[1149px]:ml-2">
                  /{" "}
                  <span className="ml-3 max-[1149px]:ml-2">
                    {viewed.length === channels.length ? "All" : viewed.length + " of"} {channels.length} viewed
                  </span>
                </span>
              )}
            </small>
          </div>
          {!clientView && (
            <div className="flex gap-2 mr-5 max-[1149px]:hidden">
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Previous post"
                disabled={index <= 0}
                onClick={() => edit(queue[index - 1], destination)}
              >
                <ChevronLeft />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Next post"
                disabled={index < 0 || index === queue.length - 1}
                onClick={() => edit(queue[index + 1], destination)}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
          {clientView ? (
            <SignOff
              key={post.id + "/" + post.revision + "/" + channels.join(",")}
              post={post}
              viewed={viewed}
              active={active}
            />
          ) : (
            <ActionBar key={post.id} channel={active} post={post} />
          )}
        </div>
        <section
          key={post.id}
          className={
            "bg-muted p-4 space-y-4 min-w-0 min-h-[65svh] motion-safe:animate-reveal " +
            (clientView
              ? "pt-[24px] space-y-6"
              : "min-[1281px]:pt-[18px] max-[1149px]:[&_[data-slot=tabs-list]]:max-w-[375px] max-[1149px]:[&_[data-slot=tabs-trigger]]:flex-1 max-[1149px]:[&_[data-slot=tabs-trigger]]:text-xs max-[1149px]:[&_[data-slot=tabs-trigger]]:gap-1 min-[1281px]:space-y-[18px] max-[1281px]:space-y-[10px] max-[1281px]:pt-[18px]")
          }
        >
          <Tabs
            value={active}
            onValueChange={(value) => {
              setSeen([...new Set([...seen, post.id + "/" + post.revision + "/" + active])])
              setTab(value)
            }}
          >
            <TabsList
              className={
                textReview
                  ? "max-w-full flex-wrap h-auto mx-auto bg-foreground/4"
                  : "w-full h-auto min-h-9 flex-wrap mx-auto bg-foreground/4 " +
                    (clientView ? "max-w-[450px]" : "max-w-[418px]")
              }
              variant="default"
              aria-label="Preview channel"
            >
              {channels.map((c) => (
                <TabsTrigger
                  key={c}
                  value={c}
                  className={
                    textReview
                      ? "min-w-20 min-[1150px]:min-w-[133px] text-[13px]"
                      : "min-h-[29px] text-[13px] data-active:font-semibold"
                  }
                >
                  {!clientView && viewed.includes(c) && <Check className="size-3 text-primary" />}
                  {c}
                  {clientView && !textReview && <span>v{post.revision}</span>}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div
            key={active}
            className={"mx-auto motion-safe:animate-reveal " + (textReview ? "max-w-[510px] pt-1" : previewWidth)}
          >
            {active ? (
              <Preview layout={clientView ? "client" : "review"} post={post} channel={active} />
            ) : (
              <p>Choose a destination before review.</p>
            )}
            {previous !== undefined && post.format === "Text" && previous !== current && (
              <section className="grid gap-4 pt-[19px]">
                <p className="rounded-lg bg-secondary text-secondary-foreground text-[13px] p-3 min-h-[46px] flex items-center gap-2 font-medium">
                  <History className="size-4" />
                  Updated in version {post.revision}.{" "}
                  {clientView ? "Review the changes below." : "Compare versions to see the changes."}
                </p>
                {clientView && (
                  <>
                    <h3 className="text-[11px] uppercase tracking-wider pt-11 pl-2">What changed</h3>
                    <Card>
                      <CardContent className="relative grid sm:grid-cols-2 gap-10 min-h-20 px-5 text-[13px]">
                        <ArrowRight className="max-sm:hidden absolute text-muted-foreground size-4 left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2" />
                        {[
                          [previous, (shared ? "You approved version " : "Previous version ") + approved?.revision],
                          [current, "Version " + post.revision]
                        ].map(([body, label]) => (
                          <div key={label} className="grid gap-2 content-start">
                            <small>{label}</small>
                            <p
                              className={
                                body === previous ? "text-destructive font-medium" : "text-primary font-medium"
                              }
                            >
                              {changedExcerpt(body, body === previous ? current : previous)}
                            </p>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  </>
                )}
              </section>
            )}
          </div>
        </section>
        <ReviewComments
          key={post.id + "/" + post.revision + "/" + post.reviewRound}
          post={post}
          channel={active}
          clientView={clientView}
        />
      </div>
    </>
  )
}
