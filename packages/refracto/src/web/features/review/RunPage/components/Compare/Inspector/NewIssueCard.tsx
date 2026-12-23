import { Body1, Body1Strong, Button, Caption1Strong, Card } from "@fluentui/react-components"
import { Copy20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import type { Issue } from "../../../../../../../review/model.ts"
import { levels } from "../../../../../../shared/components/IssueLevel/levels.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useNotify } from "../../../../../../shared/hooks/useNotify.tsx"
import { AcceptIssueDialog } from "./AcceptIssueDialog.tsx"
import { useNewIssueCardStyles } from "./NewIssueCard.styles.ts"

export interface NewIssueCardProps {
  issue: Issue
  /** Whether the picture points at it. */
  isActive: boolean
  onSelect: () => void
  onAccept?: (reason: string) => void
}

export function NewIssueCard({ issue, isActive, onSelect, onAccept }: NewIssueCardProps) {
  const classes = useNewIssueCardStyles()
  const clipboard = useClipboard()
  const notify = useNotify()
  const { number, title, rule, level, element, standard, advice } = issue

  return (
    <Card
      selected={isActive}
      checkbox={{ "aria-label": `Show issue ${number} on the picture` }}
      className={classes.card}
      onClick={onSelect}
    >
      <span className={classes.heading}>
        <span aria-hidden className={classes.number} style={{ background: levels[level].color }}>
          <Caption1Strong>{number}</Caption1Strong>
        </span>
        <Body1Strong>{title}</Body1Strong>
      </span>
      <Body1>{advice}</Body1>
      <Quiet isSmall>
        {level}, {standard}
      </Quiet>
      <span className={classes.actions}>
        <Button
          size="small"
          icon={<Copy20Regular fontSize={16} />}
          onClick={(event) => {
            event.stopPropagation()
            clipboard.copy(`${title} (${rule}) on ${element}. ${advice}`)
            notify({ title: "Fix copied", body: "Paste it into your coding agent." })
          }}
        >
          Copy fix
        </Button>
        {onAccept && <AcceptIssueDialog issue={issue} onAccept={onAccept} />}
      </span>
    </Card>
  )
}
