import { Button, useRestoreFocusTarget } from "@fluentui/react-components"
import { Add20Regular, PeopleCheckmark24Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { ReviewRule } from "../../../../../../review/model.ts"
import type { NewReviewRule } from "../../../../../../review/source.ts"
import {
  useAddReviewRuleMutation,
  useGetReviewSettingsQuery,
  useUpdateReviewRuleMutation
} from "../../../../../shared/api/reviewApi.ts"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingsProblem } from "../SettingsProblem.tsx"
import { SettingsSkeleton } from "../SettingsSkeleton.tsx"
import { ApprovalSettings } from "./ApprovalSettings.tsx"
import { useReviewSettingsStyles } from "./ReviewSettings.styles.ts"
import { RuleDialog } from "./RuleDialog.tsx"
import { RuleList } from "./RuleList.tsx"
import { TurnSettings } from "./TurnSettings.tsx"

interface OpenRule {
  isOpen: boolean
  /** The one to change. Without it, the dialog makes a new one. */
  rule?: ReviewRule
}

/** How many people have to approve a run, and who is asked. */
export function ReviewSettings() {
  const classes = useReviewSettingsStyles()
  const save = useSave()
  const restoresFocus = useRestoreFocusTarget()
  const { data: settings, error, isFetching, refetch } = useGetReviewSettingsQuery()
  const [addRule] = useAddReviewRuleMutation()
  const [updateRule] = useUpdateReviewRuleMutation()
  const [dialog, setDialog] = useState<OpenRule>({ isOpen: false })
  /** A rule that moved to the other list, where the keyboard has to follow. */
  const [movedId, setMovedId] = useState<string | null>(null)

  if (!settings) {
    return error ? (
      <SettingsProblem icon={<PeopleCheckmark24Regular />} error={error} isRetrying={isFetching} onRetry={refetch} />
    ) : (
      <SettingsSkeleton cardCount={3} />
    )
  }

  const list = { movedId, onMove: setMovedId, onEdit: (rule: ReviewRule) => setDialog({ isOpen: true, rule }) }

  function handleSave(next: NewReviewRule) {
    const { rule } = dialog
    setDialog({ ...dialog, isOpen: false })
    void save("The change wasn’t saved", () =>
      (rule ? updateRule({ id: rule.id, change: next }) : addRule(next)).unwrap()
    )
  }

  return (
    <>
      <ApprovalSettings settings={settings} />
      <Section
        title="Who reviews"
        action={
          <Button {...restoresFocus} icon={<Add20Regular />} onClick={() => setDialog({ isOpen: true })}>
            Add a rule
          </Button>
        }
      >
        <div className={classes.lists}>
          <RuleList {...list} title="Required" rules={settings.rules.filter(({ isOptional }) => !isOptional)} />
          <RuleList {...list} title="Optional" rules={settings.rules.filter(({ isOptional }) => isOptional)} />
        </div>
      </Section>
      <TurnSettings settings={settings} />
      <RuleDialog {...dialog} onClose={() => setDialog({ ...dialog, isOpen: false })} onSave={handleSave} />
    </>
  )
}
