import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { ChevronDown, Users } from "lucide-react"
import { type ReactNode } from "react"
import { type Step, editors, minimum } from "../domain/approvalSteps"
import { stepDefinition, channels, type Organization } from "../domain/model"
import { Choice } from "../ui/Choice"

export function ReviewStep({
  index,
  step,
  accounts,
  onChange,
  remove,
  delay,
  children,
  demo
}: {
  index: number
  step: Step
  accounts: Organization["accounts"]
  onChange: (s: Step) => void
  remove: () => void
  delay: string
  children?: ReactNode
  demo: boolean
}) {
  const names = editors(step)

  const options =
    step.condition === "Accounts"
      ? accounts.map((a) => ({ id: a.id, name: a.platform + " / " + a.name }))
      : channels.map((name) => ({ id: name, name }))

  const required = minimum(step)
  const approver = step.role === "Admins" ? "admin" : "editor"
  const roster = names.join(", ")

  const roleSummary =
    required === 1 ? "Any " + approver + " can approve." : required + " " + approver + "s must approve."

  const rule = step.rule === "At least" ? "At least " + (step.count ?? 1) : step.rule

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
            {roster ? rule + " from " + roster + "." : roleSummary}
            {!!step.hours && " Due in " + step.hours + (step.hours === 1 ? " hour." : " hours.")}{" "}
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
          Approvers
          <Choice
            label="Approvers"
            value={step.role ?? "By email"}
            options={["By email", "Admins", "Editors"]}
            onChange={(v) =>
              onChange({
                ...step,
                editors: "",
                role: v === "By email" ? undefined : stepDefinition.shape.role.parse(v),
                rule: "Anyone",
                count: undefined
              })
            }
          />
        </Label>
        {!step.role && (
          <>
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
          </>
        )}
        <div className="flex flex-wrap gap-4">
          <Label className="grid gap-2">
            Who must approve?
            <Choice
              label="Required editors"
              value={step.rule}
              options={stepDefinition.shape.rule.options.filter((o) => o !== "Everyone" || !step.role)}
              onChange={(v) =>
                onChange({ ...step, count: v === "At least" ? 2 : undefined, rule: stepDefinition.shape.rule.parse(v) })
              }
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
          {step.rule === "At least" && (
            <Label className="grid gap-2">
              Approvals needed
              <Input
                type="number"
                min={1}
                max={50}
                value={step.count ?? ""}
                onChange={(e) => onChange({ ...step, count: e.target.value ? Number(e.target.value) : undefined })}
              />
            </Label>
          )}
          <Label className="grid gap-2">
            Due after (hours)
            <Input
              type="number"
              className="w-32"
              min={1}
              max={720}
              placeholder="Optional"
              value={step.hours ?? ""}
              onChange={(e) => onChange({ ...step, hours: e.target.value ? Number(e.target.value) : undefined })}
            />
          </Label>
          {children}
          <Label className="grid gap-2">
            Apply this step to
            <Choice
              label="Step condition"
              value={step.condition ?? "Every post"}
              options={["Every post", "Channels", "Accounts", "Labels"]}
              onChange={(v) =>
                onChange({
                  ...step,
                  condition: v === "Every post" ? undefined : stepDefinition.shape.condition.parse(v),
                  matches: undefined
                })
              }
            />
          </Label>
          {step.condition === "Labels" && (
            <Label className="grid gap-2 w-full">
              Match any label
              <Input
                placeholder="Separate labels with commas"
                value={step.matches?.join(",") ?? ""}
                onChange={(e) => onChange({ ...step, matches: e.target.value.split(",") })}
              />
            </Label>
          )}
          {step.condition && step.condition !== "Labels" && (
            <div className="flex flex-wrap gap-3 w-full">
              {options.length === 0 && <small>Connect an account to use this condition.</small>}
              {options.map(({ id, name }) => (
                <Label key={id}>
                  <Checkbox
                    checked={!!step.matches?.includes(id)}
                    onCheckedChange={(v) =>
                      onChange({
                        ...step,
                        matches: v ? [...(step.matches ?? []), id] : step.matches?.filter((k) => k !== id)
                      })
                    }
                  />
                  {name}
                </Label>
              ))}
            </div>
          )}
        </div>
        <Button className="justify-self-end text-destructive" variant="ghost" onClick={remove}>
          Remove internal step
        </Button>
      </div>
    </details>
  )
}
