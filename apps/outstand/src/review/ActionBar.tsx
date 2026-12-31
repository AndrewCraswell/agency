import { Button } from "@buildkitgg/shadcn/button"
import { Check, CalendarClock, Link } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { approveInternally } from "../domain/approval"
import { canVote, activeStep } from "../domain/approvalSteps"
import { type Post } from "../domain/model"
import { reviewError } from "../domain/posts"
import { timeIssue } from "../domain/scheduling"
import { Field } from "../ui/Field"

export function ActionBar({ post, channel }: { post: Post; channel: string }) {
  const { account, save, data, edit, now, savingPost } = useOrganization()
  const busy = savingPost === post.id
  const paused = data.preferences["paused-" + post.workspaceId] === "yes"

  const [date, setDate] = useState(post.date)

  const issue = date ? timeIssue(post, date, data.posts, data.accounts, now, data.preferences) : ""

  if (account.session?.access === "Contributor") {
    return null
  }

  return (
    <div className="space-y-3">
      {post.status === "In review" && (
        <>
          <div className="flex flex-wrap gap-3">
            <Button
              data-request=""
              className="min-[1024px]:w-[173px] text-[13px]"
              variant="outline"
              onClick={() => edit(post, "07.03", { channel })}
            >
              Request changes
            </Button>
            <Button
              data-approve=""
              className="min-[1024px]:w-[175px] min-[1150px]:w-[180px] text-[13px]"
              disabled={busy || !!reviewError(post) || !canVote(post, account.email, account.session)}
              onClick={() => {
                const next = approveInternally(data, post, new Date(), account.email, account.session)
                void save(next, next.status === "In review" ? "07.02" : "07.11")
              }}
            >
              <Check />
              {activeStep(post) ? (
                "Approve step"
              ) : (
                <>
                  Approve {post.channels.length} {post.channels.length === 1 ? "version" : "versions"}
                </>
              )}
            </Button>
          </div>
        </>
      )}
      {post.status === "Approved" && !!post.clientReview?.length && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => edit(post, "07.08")}>
            Preview client review
          </Button>
          <Button onClick={() => edit(post, "06.07")}>
            <Link /> Shared links
          </Button>
        </div>
      )}
      {post.status === "Approved" && !post.clientReview?.length && (
        <>
          {import.meta.env.DEV && (
            <Button variant="outline" disabled={busy || paused} onClick={() => edit(post, "06.02")}>
              Publish now
            </Button>
          )}
          <Field label="Publish time" type="datetime-local" value={date} onChange={setDate} />
          {issue && (
            <p role="alert" className="text-destructive">
              {issue}
            </p>
          )}
          {paused && <p>Resume publishing for this client to schedule a post.</p>}
          <Button
            disabled={busy || paused || !date || !!issue}
            onClick={() => save({ ...post, date, status: "Scheduled" })}
          >
            <CalendarClock />
            Schedule post
          </Button>
          <p>
            <small>
              {import.meta.env.DEV
                ? "Outstand simulates publishing at the scheduled time. Nothing goes live."
                : "Schedules are saved in your plan. Automatic delivery is off."}
            </small>
          </p>
        </>
      )}
    </div>
  )
}
