import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Users, ShieldCheck } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { reviewChannels, reviewDeadlineError, suggestedReviewChannels, threshold } from "../domain/approval"
import { applicableSteps, readSteps } from "../domain/approvalSteps"
import { workspaceZone, scheduleInstant } from "../domain/clock"
import { zoneName } from "../domain/dates"
import { canManage } from "../domain/identity"
import { reviewError } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { ChangedVersion } from "./ChangedVersion"
import { ConfirmVersions } from "./ConfirmVersions"
import { RequestChanges } from "./RequestChanges"
import { reviewChannel } from "./reviewState"

export function ReviewPanel({ parent }: { parent: string }) {
  const { correction, account, id, draft, save, go, data, now } = useOrganization()
  const workflow = data.preferences[draft.workspaceId + "Approval workflow"] ?? "In order"
  const stages = applicableSteps(data, draft)
  const configured = readSteps(data.preferences[draft.workspaceId + "approvalSteps"]).length > 0
  const [skipped, setSkipped] = useState<number[]>([])

  const fallback = configured ? "No internal steps apply to this post." : "An editor checks every version."
  const order = stages.length && workflow === "In order" ? stages.map((s) => s.step.name).join(" → ") : fallback

  const disabled = workflow === "Off"
  const required = threshold(data, draft.workspaceId)

  const admin = canManage(account.session)
  const mandatory = reviewChannels(data, draft)
  const [scope, setScope] = useState(() => suggestedReviewChannels(data, draft))
  const [skipInternal, setSkipInternal] = useState(false)
  const [reason, setReason] = useState("")
  const [membersOnly, setMembersOnly] = useState(!!draft.reviewMembersOnly)
  const omitted = mandatory.filter((channel) => !scope.includes(channel))
  const override = skipInternal || !!skipped.length || !!omitted.length

  const zone = workspaceZone(data.preferences, draft.workspaceId)

  const [deadline, setDeadline] = useState(() => {
    if (!draft.reviewBy) {
      return ""
    }

    const date = new Date(draft.reviewBy)

    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
      .format(date)
      .replace(" ", "T")
  })

  const [schedule, setSchedule] = useState(
    draft.scheduleAfterApproval ?? data.preferences[draft.workspaceId + "Schedule after approval"] === "yes"
  )

  const publication = scheduleInstant(draft.date, zone)
  const upcoming = publication !== undefined && publication > now.getTime()
  const auto = schedule && upcoming
  const manual = upcoming ? "Scheduling is off for this post." : "Choose a future time to schedule this post."
  const due = deadline ? scheduleInstant(deadline, zone) : undefined
  const bypass = skipInternal || (configured && stages.every(({ index }) => skipped.includes(index)))
  const noReview = disabled || (bypass && !scope.length)
  const error = !noReview && deadline ? reviewDeadlineError(due, now.getTime(), auto ? publication : undefined) : ""
  const direct = workflow === "One step" && !!scope.length

  const reviewable = draft.status === "In review" && !reviewError(draft)

  const submitLabel = reviewable ? "Restart review" : "Start review"
  const expiry = data.preferences[draft.workspaceId + "Review links expire after"] ?? "14 days"
  const access = ["Invited guests and members", "Workspace members only"]

  if (account.session?.access === "Contributor") {
    return null
  }

  if (id === "06.03") {
    return (
      <>
        <div className="flex flex-wrap gap-2 items-center border-b pb-5 -mt-2">
          <h3 className="grow text-[15px] wrap-anywhere">
            {draft.title}, version {draft.revision}
          </h3>
          {draft.channels.map((c) => (
            <ChannelMark key={c} channel={c} />
          ))}
        </div>
        <section className="pt-1 space-y-4">
          {disabled ? (
            <p>
              Approvals are off for this client. You can save the post as approved or change the workflow in Settings.
            </p>
          ) : (
            <>
              {!direct && (
                <div className="flex flex-wrap gap-3 items-center">
                  <Badge variant="secondary" className="rounded-lg size-10 [&>svg]:size-4">
                    <Users />
                  </Badge>
                  <div className="grow">
                    <h3>{skipInternal ? "Skip internal review" : "Internal review"}</h3>
                    <small>{skipInternal ? "Internal reviewers won’t need to approve this post." : order}</small>
                  </div>
                  {admin && workflow === "In order" && (!configured || stages.length === 1) && (
                    <Label className="text-[13px]">
                      <Checkbox checked={skipInternal} onCheckedChange={setSkipInternal} />
                      Skip this step
                    </Label>
                  )}
                </div>
              )}
              {admin && workflow === "In order" && stages.length > 1 && (
                <details className="w-full sm:pl-[52px]">
                  <summary className="cursor-pointer text-sm font-medium text-primary">Skip individual steps</summary>
                  {stages.map(({ step, index }) => (
                    <Label key={index} className="mt-3">
                      <Checkbox
                        checked={skipped.includes(index)}
                        onCheckedChange={(checked) =>
                          setSkipped(checked ? [...skipped, index] : skipped.filter((item) => item !== index))
                        }
                      />
                      Skip {step.name}
                    </Label>
                  ))}
                </details>
              )}
              <div className="flex gap-3 items-center">
                <Badge variant="secondary" className="rounded-lg size-10 [&>svg]:size-4">
                  <ShieldCheck />
                </Badge>
                <div>
                  <h3>
                    {scope.length
                      ? "Client approval for " + new Intl.ListFormat("en").format(scope)
                      : "Plan client sign-off"}
                  </h3>
                  {scope.length ? (
                    <small>
                      {required === 1
                        ? "One reviewer must approve each version."
                        : required + " reviewers must approve each version."}
                    </small>
                  ) : (
                    <small>No channels selected.</small>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-3 sm:pl-[52px] [&_label]:text-[13px]">
                {draft.channels.map((c) => (
                  <Label key={c}>
                    <Checkbox
                      checked={scope.includes(c)}
                      disabled={!admin && mandatory.includes(c)}
                      onCheckedChange={(checked) => setScope(checked ? [...scope, c] : scope.filter((s) => s !== c))}
                    />
                    {c}
                  </Label>
                ))}
              </div>
              {override && (
                <div className="grid gap-2">
                  <Label htmlFor="review-exception">Reason for skipping approval</Label>
                  <Input
                    id="review-exception"
                    aria-describedby="review-exception-help"
                    required
                    maxLength={250}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                  <small id="review-exception-help">
                    {omitted.length > 0 &&
                      "Skipping client approval for " + new Intl.ListFormat("en").format(omitted) + ". "}
                    The audit log will include your reason.
                  </small>
                </div>
              )}
            </>
          )}
        </section>
        <div className="grid gap-5 [&_input]:h-10 [&_label]:text-[13px]">
          {!noReview && (
            <div className="grid gap-4 sm:grid-cols-2 items-start">
              <div className="grid gap-2">
                <Label htmlFor="review-deadline">Review by</Label>
                <Input
                  id="review-deadline"
                  type="datetime-local"
                  aria-invalid={!!error}
                  aria-describedby="review-deadline-help"
                  value={deadline}
                  onChange={(event) => setDeadline(event.target.value)}
                />
                <small id="review-deadline-help">
                  {zoneName(now, zone)}. Optional.
                  {error && (
                    <span role="alert" className="block text-destructive">
                      {error}
                    </span>
                  )}
                </small>
              </div>
              {scope.length > 0 && (
                <div className="grid gap-2 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10">
                  <Label className="grid gap-2">
                    Guest access
                    <Choice
                      label="Guest access"
                      value={access[membersOnly ? 1 : 0]}
                      options={access}
                      onChange={(option) => setMembersOnly(option === access[1])}
                    />
                  </Label>
                  <small>
                    {membersOnly ? "Guest links are off for this review." : "Links expire in " + expiry + "."}
                  </small>
                </div>
              )}
            </div>
          )}
          <Label className="flex gap-2 flex-wrap">
            <Checkbox checked={auto} onCheckedChange={setSchedule} disabled={!upcoming} />
            Schedule after approval{" "}
            {upcoming &&
              "for " +
                new Date(publication).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: zone,
                  timeZoneName: "short"
                })}
          </Label>
        </div>
        <div className="flex items-start gap-3">
          <ShieldCheck className="size-4 text-primary" />
          <div>
            <h3>{auto ? "If the time passes or conflicts, choose another time." : manual}</h3>
            <small>
              {noReview
                ? "This marks the post as approved."
                : "This saves the review in Outstand. No email will be sent."}
            </small>
          </div>
        </div>
        <div className="mt-auto sticky bottom-0 bg-background flex flex-wrap justify-end gap-3 border-t pt-4 sm:pt-[22px] [&>button]:text-[13px]">
          <Button className="w-[86px]" variant="outline" onClick={() => go(parent)}>
            Cancel
          </Button>
          <Button
            className="w-40"
            disabled={
              draft.status === "Published" ||
              !!reviewError(draft) ||
              !!error ||
              (override && (!admin || !reason.trim()))
            }
            onClick={() => {
              return save(
                {
                  ...draft,
                  status: "In review",
                  clientReview: scope,
                  reviewBy: noReview || !due ? undefined : new Date(due).toISOString(),
                  reviewException: override ? reason.trim() : undefined,
                  skipInternalReview: skipInternal || undefined,
                  skippedSteps: skipped.length ? skipped : undefined,
                  reviewMembersOnly: membersOnly && scope.length ? true : undefined,
                  scheduleAfterApproval: auto
                },
                draft.format === "Article" ? "04.04" : "07.02"
              )
            }}
          >
            {noReview ? "Mark approved" : submitLabel}
          </Button>
        </div>
      </>
    )
  }

  if (id === "07.03") {
    return (
      <RequestChanges
        post={draft}
        onCancel={() => go(parent)}
        initialChannel={
          correction && draft.channels.includes(correction.channel) ? correction.channel : reviewChannel(draft)
        }
      />
    )
  }

  if (id === "07.15") {
    return <ChangedVersion parent={parent} />
  }

  return <ConfirmVersions post={draft} back={() => go(parent)} />
}
