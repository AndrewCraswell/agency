import { Body1Strong, Button, Card, CardFooter, Checkbox, mergeClasses } from "@fluentui/react-components"
import type { MouseEvent, ReactNode } from "react"
import { Desk } from "../../../../../shared/components/Desk/Desk.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useReviewCardStyles } from "./ReviewCard.styles.ts"

export interface CardSelection {
  isSelected: boolean | "mixed"
  onSelect: (isSelected: boolean) => void
}

export interface ReviewCardProps {
  label: string
  selectLabel: string
  title: string
  subtitle: string
  kind: string
  height: number
  /** Null once there is nothing to decide. */
  selection: CardSelection | null
  /** While something is selected, every card shows its checkbox. */
  isSelecting: boolean
  isSmall?: boolean
  /** After the title. */
  end?: ReactNode
  onOpen: () => void
  /** The pictures on the desk. */
  children: ReactNode
}

/** Something to review, as a large picture with its name. */
export function ReviewCard(props: ReviewCardProps) {
  const { label, selectLabel, title, subtitle, kind, height, selection, isSelecting, isSmall = false } = props
  const { end, onOpen, children } = props
  const classes = useReviewCardStyles()
  const isSelected = selection?.isSelected === true

  function handleClick({ target }: MouseEvent) {
    if (!(target instanceof Element && target.closest("input, .fui-Checkbox"))) {
      onOpen()
    }
  }

  return (
    <Card
      aria-label={label}
      focusMode="off"
      className={mergeClasses(classes.card, !isSelecting && classes.quiet, isSelected && classes.selected)}
      {...(selection && {
        selected: isSelected,
        onSelectionChange: (_, { selected }) => selection.onSelect(selected),
        floatingAction: (
          <Checkbox
            checked={selection.isSelected}
            aria-label={selectLabel}
            className={mergeClasses("change-checkbox", classes.checkbox)}
            onChange={(_, { checked }) => selection.onSelect(Boolean(checked))}
          />
        )
      })}
      onClick={handleClick}
    >
      <Desk kind={kind} height={height}>
        {children}
      </Desk>
      <CardFooter className={mergeClasses(classes.footer, isSmall && classes.smallFooter)}>
        <span className={classes.words}>
          <Button
            appearance="transparent"
            className={classes.title}
            onClick={(event) => {
              event.stopPropagation()
              onOpen()
            }}
          >
            <Body1Strong wrap={false} truncate>
              {title}
            </Body1Strong>
          </Button>
          <Quiet isTruncated>{subtitle}</Quiet>
        </span>
        {end}
      </CardFooter>
    </Card>
  )
}
