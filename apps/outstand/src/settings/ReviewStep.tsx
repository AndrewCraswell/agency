import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { ChevronDown, Users } from "lucide-react"
import { type ReactNode } from "react"
import { type Step, editors } from "../domain/approvalSteps"
import { stepDefinition } from "../domain/model"
import { Choice } from "../ui/Choice"

export function ReviewStep({
  index,
  step,
  onChange,
  remove,
  delay,
  children,
  demo
}: {
  index: number
  step: Step
  onChange: (s: Step) => void
  remove: () => void
  delay: string
  children?: ReactNode
  demo: boolean
}) {
  const names = editors(step)

  return (
    <details className="group border rounded-xl min-h-[89px] px-[18px] py-5 min-w-0" open={index > 0}>
      <summary className="flex gap-3 items-center cursor-pointer pr-4">
        <span className="p-[11px] bg-secondary text-primary rounded-lg">
          <Users size={16} />
        </span>
        <span className="grow min-w-0 wrap-anywhere">
          <span className="font-semibold">
            {index + 1}　{step.name || "Internal review"}
          </span>
          <br />
          <small>
            {names.length ? step.rule + " from " + names.join(", ") + "." : "Any editor can approve."}{" "}
            {delay !== "Never" && "Remind after " + delay + "."}
          </small>
        </span>
        <ChevronDown size={16} className="group-open:rotate-180 motion-safe:transition-transform" />
      </summary>
      <div className="grid gap-4 mt-6">
        <Label className="grid gap-2">
          Step name
          <Input maxLength={60} value={step.name} onChange={(e) => onChange({ ...step, name: e.target.value })} />
        </Label>
        <Label className="grid gap-2">
          Editor email addresses
          <Input
            value={step.editors}
            maxLength={3000}
            type="email"
            multiple
            placeholder="Any editor"
            onChange={(e) => onChange({ ...step, editors: e.target.value })}
          />
        </Label>
        <small>
          Separate addresses with commas. Only editors and admins with access can approve.{" "}
          {demo && "Use sample@example.test to test your own vote."}
        </small>
        <div className="flex flex-wrap gap-4">
          <Label className="grid gap-2">
            Who must approve?
            <Choice
              label="Required editors"
              value={step.rule}
              options={stepDefinition.shape.rule.options}
              onChange={(v) => onChange({ ...step, rule: stepDefinition.shape.rule.parse(v) })}
            />
          </Label>
          <Label className="grid gap-2">
            Review again if this changes
            <Choice
              label="Review scope"
              value={step.scope}
              options={stepDefinition.shape.scope.options}
              onChange={(v) => onChange({ ...step, scope: stepDefinition.shape.scope.parse(v) })}
            />
          </Label>
          {children}
        </div>
        <Button className="justify-self-end text-destructive" variant="ghost" onClick={remove}>
          Remove internal step
        </Button>
      </div>
    </details>
  )
}
