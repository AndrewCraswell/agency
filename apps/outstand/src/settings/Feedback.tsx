import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { useState } from "react"
import { recordFeedback } from "../application/preferences"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"

type FeedbackProps = { parent: string }

export function Feedback({ parent }: FeedbackProps) {
  const { data, go, change } = useOrganization()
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
      <Label className="grid pt-3">
        <Textarea
          aria-label="Feedback"
          placeholder="What happened?"
          className="min-h-40 font-normal p-4"
          value={summary}
          onChange={(e) => write(e.target.value)}
        />
      </Label>
      <Label className="pt-4">
        <Checkbox checked={contact} onCheckedChange={set} />
        You can contact me about this.
      </Label>
      <small>Saved privately. No screenshots or account details will be sent.</small>
      <footer className="mt-auto pt-6 border-t flex gap-3 justify-end">
        <Button className="w-[86px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          disabled={!summary.trim()}
          onClick={() => {
            change((w) => recordFeedback(w, summary, category, contact))
            go(parent)
          }}
        >
          Save feedback privately
        </Button>
      </footer>
    </>
  )
}
