import { Button } from "@buildkitgg/shadcn/button"
import { toast } from "@buildkitgg/shadcn/toast"
import { Bell } from "lucide-react"
import { useState } from "react"
import { recordReminder } from "../application/postTransitions"
import { useOrganization } from "../context"
import { nextReminder, pendingFor } from "../domain/approval"
import type { Post } from "../domain/model"
import { reviewMoment } from "./reviewState"

type ReviewReminderProps = { post: Post }

export function ReviewReminder({ post }: ReviewReminderProps) {
  const { data, change, flush, status, now } = useOrganization()
  const next = nextReminder(post, data)
  const due = next !== undefined && next <= now.getTime()
  const [saving, wait] = useState(false)
  const [error, fail] = useState("")
  const waiting = post.reviewEmails?.filter((email) => pendingFor(post, email).length)

  async function handleReminder() {
    if (saving) {
      return
    }

    wait(true)
    fail("")

    try {
      const saved = change((w) => recordReminder(w, post, new Date()), "Added a review reminder for " + post.title)

      if (!saved || !(await flush())) {
        fail("Couldn’t save this reminder. Check the latest review before trying again.")

        return
      }

      toast.add({ title: "Reminder saved in Outstand. No email was sent." })
    } catch {
      fail("Couldn’t save this reminder. Check your connection and try again.")
    } finally {
      wait(false)
    }
  }

  return (
    <section aria-label="Client reminders" className="grid justify-items-start gap-2 rounded-xl bg-muted px-3 py-3">
      <h3 className="flex gap-2 items-center">
        <Bell size={15} className="text-primary" />
        Client reminders
      </h3>
      {!!waiting?.length && (
        <details className="text-[13px] wrap-anywhere">
          <summary className="cursor-pointer focus-visible:outline-ring">
            {waiting.length} {waiting.length === 1 ? "reviewer" : "reviewers"} left
          </summary>
          <ul className="mt-2 grid gap-1.5">
            {waiting.map((email) => (
              <li key={email}>
                {email}
                <small className="block">{pendingFor(post, email).join(", ")}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {post.remindedAt && <small>Last reminder {reviewMoment(post.remindedAt)}</small>}
      {next !== undefined && (
        <small className={due ? "text-amber-800 dark:text-amber-300" : ""}>
          {due ? "Reminder due since " : "Next reminder "}
          {reviewMoment(next)}
        </small>
      )}
      {next === undefined && <small>No automatic reminder scheduled.</small>}
      <small>Saved in Outstand only. No email is sent.</small>
      {error && (
        <p role="alert" className="text-destructive text-[13px]">
          {error}
        </p>
      )}
      <Button variant="outline" size="sm" disabled={saving || status === "Saving…"} onClick={handleReminder}>
        {saving ? "Saving…" : "Add reminder"}
      </Button>
    </section>
  )
}
