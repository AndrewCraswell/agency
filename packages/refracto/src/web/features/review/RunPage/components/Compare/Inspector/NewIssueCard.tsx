import {
  Badge,
  Body1,
  Body1Strong,
  Button,
  Caption1Strong,
  Card,
  Link,
  mergeClasses,
  Text
} from "@fluentui/react-components"
import { Copy16Regular, Open12Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import type { Issue } from "../../../../../../../review/model.ts"
import { levels } from "../../../../../../shared/components/IssueLevel/levels.tsx"
import { useNotify } from "../../../../../../shared/hooks/useNotify.tsx"
import { CodeLine } from "./CodeLine.tsx"
import { IgnoreIssueDialog } from "./IgnoreIssueDialog.tsx"
import { useNewIssueCardStyles } from "./NewIssueCard.styles.ts"
import { StandardTags } from "./StandardTags.tsx"

export interface NewIssueCardProps {
  issue: Issue
  /** The picture points at it, and the card says how to fix it. */
  isActive: boolean
  onSelect: () => void
  onIgnore?: (reason: string) => void
}

export function NewIssueCard({ issue, isActive, onSelect, onIgnore }: NewIssueCardProps) {
  const classes = useNewIssueCardStyles()
  const clipboard = useClipboard()
  const notify = useNotify()
  const { number, title, rule, level, element, standard, helpUrl, advice } = issue
  const place = element ? ` on ${element}` : ""

  return (
    <Card
      selected={isActive}
      checkbox={{
        "aria-label": `Show issue ${number} on the picture`,
        // On the page, the space bar shows the picture from before.
        onKeyDown: (event) => event.stopPropagation()
      }}
      className={mergeClasses(classes.card, isActive && classes.active)}
      onSelectionChange={onSelect}
    >
      <span className={classes.heading}>
        <span aria-hidden className={classes.number} style={{ background: levels[level].markColor }}>
          <Caption1Strong>{number}</Caption1Strong>
        </span>
        <Body1Strong>{title}</Body1Strong>
      </span>
      <span className={classes.facts}>
        <Badge appearance="tint" shape="rounded" color={levels[level].badgeColor}>
          {level}
        </Badge>
        <Text font="monospace" size={200} className={classes.rule}>
          {rule}
        </Text>
      </span>
      {isActive && (
        <>
          <Body1 className={classes.advice}>{advice}</Body1>
          {element && <CodeLine code={element} />}
          {(standard ?? helpUrl) && (
            <span className={classes.facts}>
              {standard && <StandardTags {...standard} />}
              {helpUrl && (
                <Link
                  href={helpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={classes.link}
                  onClick={(event) => event.stopPropagation()}
                >
                  Learn more <Open12Regular />
                </Link>
              )}
            </span>
          )}
          <span className={classes.facts}>
            <Button
              size="small"
              icon={<Copy16Regular />}
              onClick={() => {
                clipboard.copy(`${title} (${rule})${place}. ${advice}`)
                notify({ title: "Fix copied", body: "Paste it into your coding agent." })
              }}
            >
              Copy fix
            </Button>
            {onIgnore && <IgnoreIssueDialog issue={issue} onIgnore={onIgnore} />}
          </span>
        </>
      )}
    </Card>
  )
}
