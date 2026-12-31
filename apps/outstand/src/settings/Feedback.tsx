import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { useState } from "react"
import { recordFeedback } from "../application/preferences"
import { useOrganization } from "../context"
import { download } from "../print"
import { Choice } from "../ui/Choice"
import { useSettingsSave } from "./useSettingsSave"

type FeedbackProps = { parent: string }

export function Feedback({ parent }: FeedbackProps) {
  const { account, data, go, change } = useOrganization()
  const { saving, error, submit } = useSettingsSave()
  const canSave = account.session?.role !== "Member"
  const [summary, write] = useState(data.preferences.feedback || "")
  const [category, choose] = useState(data.preferences.feedbackType || "Report a problem")
  const [contact, set] = useState(data.preferences.feedbackContact === "yes")

  return (
    <>
      <div className="pt-4 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10">
        <Choice
          label="Feedback type"
          value={category}
          options={["Report a problem", "Suggest a feature", "Share feedback"]}
          onChange={choose}
        />
      </div>
      <div className="grid pt-3">
        <Textarea
          aria-label="Feedback"
          placeholder={category === "Report a problem" ? "What happened?" : "What would you like to share?"}
          maxLength={60000}
          disabled={saving}
          className="min-h-40 font-normal p-4"
          value={summary}
          onChange={(e) => write(e.target.value)}
        />
      </div>
      <Label className="pt-4">
        <Checkbox checked={contact} disabled={saving} onCheckedChange={set} />
        You can contact me about this.
      </Label>
      <small>
        {canSave
          ? "Organization admins can see saved feedback. Nothing goes to support."
          : "Download a copy for your records. Nothing goes to support."}
      </small>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <footer className="mt-auto pt-6 border-t flex gap-3 justify-end flex-wrap">
        <Button className="w-[86px]" disabled={saving} variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          variant={canSave ? "outline" : "default"}
          disabled={!summary.trim() || saving}
          onClick={() =>
            download(
              "feedback.txt",
              [category, summary.trim(), contact ? "Open to follow-up" : "No follow-up"].join("\n\n"),
              "text/plain"
            )
          }
        >
          Download copy
        </Button>
        {canSave && (
          <Button
            disabled={!summary.trim() || saving}
            onClick={() =>
              void submit(
                () => change((w) => recordFeedback(w, summary.trim(), category, contact)),
                "Feedback saved",
                parent
              )
            }
          >
            {saving ? "Saving…" : "Save feedback"}
          </Button>
        )}
      </footer>
    </>
  )
}
