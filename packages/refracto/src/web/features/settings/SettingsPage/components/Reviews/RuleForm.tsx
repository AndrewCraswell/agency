import {
  Button,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Dropdown,
  Field,
  Option,
  Radio,
  RadioGroup
} from "@fluentui/react-components"
import { useState, type FormEvent } from "react"
import type { ReviewRule } from "../../../../../../review/model.ts"
import type { NewReviewRule } from "../../../../../../review/source.ts"
import { ReviewerPicker } from "./ReviewerPicker.tsx"
import { useRuleDialogStyles } from "./RuleDialog.styles.ts"
import { labelCondition, ruleConditions } from "./rules.ts"
import { useReviewerSearch } from "./useReviewerSearch.ts"

export interface RuleFormProps {
  rule?: ReviewRule
  onSave: (rule: NewReviewRule) => void
}

export function RuleForm({ rule, onSave }: RuleFormProps) {
  const classes = useRuleDialogStyles()
  const search = useReviewerSearch(rule)
  const { reviewer } = search
  const [condition, setCondition] = useState(rule?.condition ?? "always")
  const [isOptional, setIsOptional] = useState(rule?.isOptional ?? false)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (reviewer) {
      onSave({ reviewer: { kind: reviewer.kind, id: reviewer.id }, condition, isOptional })
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody>
        <DialogTitle>{rule ? "Change the rule" : "Add a rule"}</DialogTitle>
        <DialogContent className={classes.content}>
          <ReviewerPicker search={search} />
          <Field label="When">
            <Dropdown
              value={labelCondition(condition)}
              selectedOptions={[condition]}
              onOptionSelect={(_, { optionValue }) =>
                setCondition(ruleConditions.find((entry) => entry.condition === optionValue)?.condition ?? condition)
              }
            >
              {ruleConditions.map((entry) => (
                <Option key={entry.condition} value={entry.condition}>
                  {entry.label}
                </Option>
              ))}
            </Dropdown>
          </Field>
          <Field label="Their approval is">
            <RadioGroup
              layout="horizontal"
              value={isOptional ? "optional" : "required"}
              onChange={(_, { value }) => setIsOptional(value === "optional")}
            >
              <Radio value="required" label="Required" />
              <Radio value="optional" label="Optional" />
            </RadioGroup>
          </Field>
        </DialogContent>
        <DialogActions>
          <DialogTrigger disableButtonEnhancement>
            <Button>Cancel</Button>
          </DialogTrigger>
          <Button type="submit" appearance="primary" disabledFocusable={!reviewer}>
            {rule ? "Save" : "Add rule"}
          </Button>
        </DialogActions>
      </DialogBody>
    </form>
  )
}
