import { Body1Strong, Button, Card, CardFooter, Checkbox, mergeClasses } from "@fluentui/react-components"
import type { MouseEvent } from "react"
import type { Change } from "../../../../../../review/model.ts"
import { Desk } from "../../../../../shared/components/Desk/Desk.tsx"
import { MissingPicture } from "../../../../../shared/components/MissingPicture/MissingPicture.tsx"
import { PictureSheet, sheetOf } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { leadShot, type ReviewGroupId } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { CardStatus } from "./CardStatus.tsx"
import { useChangeCardStyles } from "./ChangeCard.styles.ts"
import { cardSizes } from "./ChangeCard.utils.ts"
import { ExampleFan } from "./ExampleFan.tsx"

export interface ChangeCardProps {
  change: Change
  group: ReviewGroupId
  review: Review
  /** Whether people can select it, and did. Null once it has a decision. */
  selection: { isSelected: boolean; onSelect: (isSelected: boolean) => void } | null
  /** While something is selected, every card shows its checkbox. */
  isSelecting: boolean
  onOpen: () => void
}

const WIDE_HEIGHT = 208
const DESK_PADDING = { width: 48, height: 36 }
const LARGEST_SCALE = 1.25

export function ChangeCard({ change, group, review, selection, isSelecting, onOpen }: ChangeCardProps) {
  const classes = useChangeCardStyles()
  const { title, subtitle, kind, spread } = change
  const name = `${title} ${subtitle}`
  const isWide = spread !== null
  const { width, height } = cardSizes[group]
  const shot = leadShot(change)
  const sheet = shot && sheetOf(shot)
  const isSelected = selection?.isSelected ?? false

  function handleClick({ target }: MouseEvent) {
    if (!(target instanceof Element && target.closest("input, .fui-Checkbox"))) {
      onOpen()
    }
  }

  return (
    <Card
      aria-label={name}
      focusMode="off"
      className={mergeClasses(classes.card, !isSelecting && classes.quiet, isSelected && classes.selected)}
      {...(selection && {
        selected: isSelected,
        onSelectionChange: (_, { selected }) => selection.onSelect(selected),
        floatingAction: (
          <Checkbox
            checked={isSelected}
            aria-label={`Select ${name}`}
            className={mergeClasses("change-checkbox", classes.checkbox)}
            onChange={(_, { checked }) => selection.onSelect(Boolean(checked))}
          />
        )
      })}
      onClick={handleClick}
    >
      <Desk kind={kind} height={isWide ? WIDE_HEIGHT : height}>
        {isWide && <ExampleFan shots={change.shots} />}
        {!isWide && !sheet && <MissingPicture />}
        {!isWide && sheet && (
          <PictureSheet
            {...sheet}
            width={width - DESK_PADDING.width}
            height={height - DESK_PADDING.height}
            maxScale={LARGEST_SCALE}
            canWipe
          />
        )}
      </Desk>
      <CardFooter className={mergeClasses(classes.footer, group === "done" && classes.smallFooter)}>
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
          <Quiet isTruncated>{spread ? `${subtitle}, ${spread}` : subtitle}</Quiet>
        </span>
        <CardStatus change={change} review={review} />
      </CardFooter>
    </Card>
  )
}
