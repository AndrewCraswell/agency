import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsTrigger, TabsList } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Clock, CircleCheck, RotateCcw, Send, Lock, ArrowRight, PencilLine } from "lucide-react"
import { useState } from "react"
import { addReviewComment, setCommentResolution } from "../application/postTransitions"
import { workspaceChannels } from "../application/reviewQueue"
import { useOrganization } from "../context"
import { approvalProgress, currentVotes, threshold } from "../domain/approval"
import { activeStep, editors, minimum, canVote, stepDeadline } from "../domain/approvalSteps"
import type { Post } from "../domain/model"
import { Face } from "../ui/Face"
import { Status } from "../ui/Status"
import { ClientComment } from "./ClientComment"
import { Discussion } from "./Discussion"
import { ReviewReminder } from "./ReviewReminder"
import { reviewDate, reviewEntryKey } from "./reviewState"

type ReviewCommentsProps = { post: Post; clientView: boolean; channel: string }

export function ReviewComments({ post, clientView, channel }: ReviewCommentsProps) {
  const { account, change, data, edit, flush } = useOrganization()
  const contributor = account.session?.access === "Contributor"
  const [drafts, setDrafts] = useState<Record<string, { note: string; visibility: string }>>({})
  const { note, visibility } = drafts[channel] ?? { note: "", visibility: "Team only" }
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")

  const update = (text: string, audience: string) =>
    setDrafts((all) => ({ ...all, [channel]: { note: text, visibility: audience } }))

  const comments =
    post.comments?.filter(
      (c) => !clientView || (!c.private && (!c.channels?.length || c.channels.includes(channel)))
    ) ?? []

  const [show, setShow] = useState("All")
  const resolved = comments.filter((c) => c.resolved).length
  const scope = resolved ? show : "All"
  const notes = clientView ? [] : post.notes.filter((n) => !comments.some((c) => c.text === n))

  const required = post.requiredApprovals ?? threshold(data, post.workspaceId)
  const current = activeStep(post)
  const due = stepDeadline(post)

  const waiting =
    current &&
    (current.role?.toLowerCase() ||
      editors(current)
        .filter((e) => !current.votes.includes(e))
        .join(", ") ||
      "another editor")

  const votes = currentVotes(post)
  const workspacePending = post.status === "Approved" && !!post.clientReview?.length

  async function saveComment(index?: number) {
    if (busy || contributor || clientView || (index === undefined && !note.trim())) {
      return
    }

    wait(true)
    fail("")

    try {
      const resolve = index !== undefined && !comments[index].resolved

      const updated =
        index === undefined
          ? change(
              (w) => addReviewComment(w, post, note, visibility === "Team only", new Date(), channel),
              "Added a review comment"
            )
          : change(
              (w) => setCommentResolution(w, post, index, resolve, new Date(), account.session),
              resolve ? "Resolved a review comment" : "Reopened a review comment"
            )

      if (!updated) {
        fail("The discussion changed. Reload to see the latest comments.")

        return
      }

      // The comment is already in the local save queue. Recovery retries that exact edit.
      if (index === undefined) {
        update("", "Team only")
      }

      await flush()
    } finally {
      wait(false)
    }
  }

  return (
    <aside
      data-motion="panel"
      className={
        "min-w-0 border-l pl-4 flex flex-col " +
        (clientView
          ? "pt-[26px] gap-5 pr-4 pl-[22px] max-xl:pr-1 max-xl:pl-3"
          : "pb-5 pt-4 gap-[18px] max-[1149px]:gap-[17px] max-[1149px]:pb-6 max-[1281px]:pr-1 max-[1281px]:pl-[18px] max-[1149px]:pr-0.5 max-[1149px]:pl-4 [&_h2]:text-[17px] [&_h2]:font-bold")
      }
    >
      <div
        className={
          clientView
            ? "flex gap-2 items-center justify-between"
            : "flex gap-2 items-center max-[1149px]:gap-0 min-[1150px]:justify-between"
        }
      >
        <h2>{clientView ? "Client sign-off" : "Review progress"}</h2>
        <Badge
          variant="secondary"
          className={"rounded-md h-6 w-[86px] text-primary font-semibold " + (clientView ? "" : "bg-transparent")}
        >
          Version {post.revision}
        </Badge>
      </div>

      {clientView ? (
        <div className="grid gap-[25px] content-start min-h-[128px] [&_small]:text-[13px]">
          <div className="flex items-center gap-2">
            <Clock className="size-4 text-amber-700" />
            <b className="grow">You</b>
            <small className="text-amber-700">{post.reviewBy ? "Due " + reviewDate(post) : "Awaiting approval"}</small>
          </div>
          {post.approvals
            ?.filter(
              (item) => item.revision === post.revision && (item.role === "Editor" || item.round === post.reviewRound)
            )
            .map((item, index) => (
              <div key={reviewEntryKey(item, index)} className="flex items-center gap-2">
                <CircleCheck className="size-4 shrink-0 text-primary" />
                <b className="grow wrap-anywhere">{item.mine ? "You" : item.name}</b>
                <small className="text-right text-primary">
                  {item.role === "Editor" ? "Editor approved" : "Approved"}
                  {item.role === "Reviewer" &&
                    !!item.channels?.length &&
                    " " + new Intl.ListFormat("en").format(item.channels)}
                </small>
              </div>
            ))}
          {required > 1 &&
            !votes.length &&
            workspaceChannels(post).map((channel) => (
              <div key={channel} className="flex items-center gap-2">
                <Clock className="size-4 shrink-0 text-amber-700" />
                <b className="grow shrink-0">{channel}</b>
                <small className="text-right text-amber-700">{required} approvals needed</small>
              </div>
            ))}
          {post.remindedAt && (
            <small>
              Reminder added {new Date(post.remindedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </small>
          )}
        </div>
      ) : (
        <>
          <div className="group/edit flex gap-2 items-start">
            {post.status === "In review" ? (
              <Clock className="bg-primary p-0.5 rounded-full text-primary-foreground size-[18px]" />
            ) : (
              <CircleCheck className="text-primary size-[18px]" />
            )}
            <div className="grid gap-1 grow">
              {post.status === "In review" &&
                (current ? (
                  <>
                    <b>{current.name}</b>
                    {due && (
                      <small>
                        Step due{" "}
                        <time dateTime={new Date(due).toISOString()}>
                          {new Date(due).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit"
                          })}
                        </time>
                      </small>
                    )}
                    <small>
                      {current.votes.length} of {minimum(current)} approved
                    </small>
                    <small className="wrap-anywhere">
                      {canVote(post, account.email, account.session)
                        ? "Waiting for your approval"
                        : "Waiting for " + waiting}
                    </small>
                  </>
                ) : (
                  <b>Waiting for your approval</b>
                ))}
              {workspacePending && <b>Waiting for client approval</b>}
              {post.status !== "In review" && !workspacePending && <Status post={post} />}
              {post.reviewBy && <small className="text-amber-700">Due {reviewDate(post)}</small>}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              className="motion-safe:transition-opacity max-[1149px]:[@media(hover:hover)]:opacity-0 group-hover/edit:opacity-100 focus-visible:opacity-100"
              aria-label="Edit post"
              onClick={() => edit(post)}
            >
              <PencilLine />
            </Button>
          </div>
          {post.clientReview?.length ? (
            <div className="flex items-start gap-2 relative before:absolute before:left-2 before:bottom-full before:h-5 before:border-l">
              <ArrowRight className="size-4 text-muted-foreground" />
              <div className="grid gap-1">
                <b>{workspaceChannels(post).join(" and ")}</b>
                <small>{required > 1 ? required + " approvals per version" : "Client approval required"}</small>
                {workspacePending &&
                  votes.length > 0 &&
                  approvalProgress(post).map(({ channel, approved }) => (
                    <small key={channel}>
                      {channel} / {approved} of {required} approved
                    </small>
                  ))}
              </div>
            </div>
          ) : (
            <div className="flex gap-2 items-center">
              <Face name={data.displayName} />
              {data.displayName}
            </div>
          )}
          {workspacePending && <ReviewReminder post={post} />}
        </>
      )}
      <div
        className={
          "border-t " +
          (clientView
            ? "pt-6 space-y-[21px]"
            : "pt-4 space-y-3 max-[1149px]:pt-2 max-[1149px]:space-y-2 max-[1149px]:[&>h2]:mb-3 ")
        }
      >
        <h2 className="flex items-center gap-4">
          Comments{" "}
          {!clientView && (
            <Badge variant="secondary" className="w-[30px] h-6 rounded-md">
              {comments.length + notes.length}
            </Badge>
          )}
        </h2>
        {resolved > 0 && (
          <Tabs value={scope} onValueChange={setShow}>
            <TabsList className="w-full" aria-label="Discussion status">
              <TabsTrigger value="All">All</TabsTrigger>
              <TabsTrigger value="Open">Open ({comments.length - resolved})</TabsTrigger>
              <TabsTrigger value="Resolved">Resolved ({resolved})</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {comments.map(
          (c, index) =>
            (scope === "All" || (scope === "Resolved") === !!c.resolved) && (
              <section
                key={reviewEntryKey(c, index)}
                className={
                  (clientView
                    ? "space-y-[10px] p-3 rounded-xl min-h-[105px] "
                    : "space-y-2 p-3 rounded-xl min-h-[105px] max-[1149px]:text-sm ") +
                  (c.private ? "bg-[#fff2d9] text-foreground dark:bg-amber-950 dark:text-amber-50" : "bg-muted")
                }
              >
                <div
                  className={
                    "flex items-center flex-wrap gap-2 max-[1149px]:gap-1 text-[13px] [&_b]:font-semibold [&_[data-slot=avatar-fallback]]:font-semibold " +
                    (c.private
                      ? "[&_[data-slot=avatar-fallback]]:bg-background [&_[data-slot=avatar-fallback]]:text-amber-800 dark:[&_[data-slot=avatar-fallback]]:text-amber-300"
                      : "[&_[data-slot=avatar-fallback]]:bg-secondary [&_[data-slot=avatar-fallback]]:text-secondary-foreground")
                  }
                >
                  <Face name={c.author} />
                  <b className="grow">{c.author}</b>
                  <small className="max-[1281px]:text-[11px]">
                    {new Date(c.at).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit"
                    })}
                  </small>
                  {!clientView && !contributor && (
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      focusableWhenDisabled
                      disabled={busy}
                      title={c.resolved ? "Reopen comment" : "Resolve comment"}
                      aria-label={(c.resolved ? "Reopen" : "Resolve") + " comment by " + c.author}
                      onClick={() => saveComment(index)}
                    >
                      {c.resolved ? <RotateCcw /> : <CircleCheck />}
                    </Button>
                  )}
                </div>
                {c.private && (
                  <small className="flex items-center gap-1 text-amber-800 dark:text-amber-100">
                    <Lock className="size-3" />
                    Team only
                  </small>
                )}
                <p className="whitespace-pre-wrap wrap-anywhere leading-[19px]">{c.text}</p>
                {(!!c.channels?.length || c.resolved) && (
                  <div className="flex flex-wrap gap-1 items-center text-muted-foreground">
                    {!!c.channels?.length && <small>{c.channels.join(", ")}</small>}
                    {c.resolved && (
                      <small className="flex items-center gap-1 text-primary">
                        <CircleCheck size={14} />
                        Resolved by {c.resolved.by}
                      </small>
                    )}
                  </div>
                )}
                <Discussion post={post} comment={c} channel={channel} client={!!clientView} />
              </section>
            )
        )}
        {scope === "All" &&
          notes.map((n, i) => (
            <div className="bg-muted p-3 rounded-xl" key={i}>
              <small>Team only</small>
              <p>{n}</p>
            </div>
          ))}
        {!comments.length && !notes.length && (
          <p className="text-muted-foreground">
            {clientView ? "No comments on " + channel + " yet." : "No comments yet."}
          </p>
        )}
        {scope === "Open" && resolved === comments.length && (
          <output className="text-muted-foreground">All comments are resolved.</output>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {clientView && <ClientComment post={post} channel={channel} />}
      {!clientView && !contributor && (
        <section className="grid gap-3 mt-auto min-[1281px]:pt-1 max-[1149px]:gap-2">
          <Tabs value={visibility} onValueChange={(value) => update(note, value)}>
            <TabsList aria-label="Comment visibility" className="w-full">
              <TabsTrigger value="Everyone">Everyone</TabsTrigger>
              <TabsTrigger value="Team only">Team only</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative">
            <Textarea
              className="min-h-12 pr-12 resize-none"
              aria-label="Review note"
              placeholder={(visibility === "Team only" ? "Private note on " : "Comment on ") + channel}
              value={note}
              disabled={busy}
              maxLength={4000}
              onChange={(e) => update(e.target.value, visibility)}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute bottom-2 right-2"
              aria-label="Add comment"
              focusableWhenDisabled
              disabled={busy || !note.trim()}
              onClick={() => saveComment()}
            >
              <Send />
            </Button>
          </div>
        </section>
      )}
    </aside>
  )
}
