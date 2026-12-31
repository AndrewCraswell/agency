import { Button } from "@buildkitgg/shadcn/button"
import { useState } from "react"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import { afterPause, formatDate } from "./billingPreview"
import { useBillingPreview } from "./useBillingPreview"

const durations = ["Pause for one month", "Pause for two months", "Pause for three months"]

export function PausePlan() {
  const { go } = useOrganization()
  const { saving, error, sample, update } = useBillingPreview()
  const [duration, choose] = useState(durations[0])
  const [reason, select] = useState(sample?.reason || "Choose a reason")
  const [review, show] = useState(false)
  const label = review ? "Confirm pause" : "Review pause dates"
  const resumes = sample && afterPause(sample.renewal, durations.indexOf(duration) + 1)

  return (
    <>
      <p className="text-muted-foreground text-[15px]">
        {sample
          ? "Pause billing for up to three months in the sample plan."
          : "Billing is disconnected. Pause dates are unavailable."}
      </p>
      <div className="grid gap-8 mt-auto [&>div]:w-full [&_select]:w-full [&_select]:h-10">
        {sample && resumes && (
          <>
            <Choice
              label="Pause duration"
              options={durations}
              value={duration}
              onChange={(v) => {
                choose(v)
                show(false)
              }}
            />
            {review && (
              <output>
                Pause on {formatDate(sample.renewal)} and resume on {formatDate(resumes)}.
              </output>
            )}
            <Button
              disabled={saving}
              onClick={() =>
                review ? void update({ change: { action: "pause", resumes } }, "Sample pause saved") : show(true)
              }
            >
              {saving ? "Saving…" : label}
            </Button>
          </>
        )}
      </div>
      {sample && (
        <div className="mt-9 grid gap-2 [&>div]:w-full [&_select]:h-10 [&_select]:w-full">
          <h3 className="text-[13px]">Why are you leaving? (optional)</h3>
          <Choice
            label="Reason"
            options={["Choose a reason", "Taking a break", "Cost", "Missing features", "Other"]}
            value={reason}
            onChange={select}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button
        variant="destructive"
        className="mt-7 mb-3 text-[13px]"
        disabled={saving}
        onClick={() =>
          sample && (sample.reason || reason !== "Choose a reason")
            ? void update(
                { reason: reason === "Choose a reason" ? undefined : reason },
                "Sample cancellation reason saved",
                "14.05"
              )
            : go("14.05")
        }
      >
        Continue to cancellation
      </Button>
    </>
  )
}
