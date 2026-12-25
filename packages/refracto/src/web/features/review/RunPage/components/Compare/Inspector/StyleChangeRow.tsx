import { Body1 } from "@fluentui/react-components"
import {
  BorderAll20Regular,
  ChevronRight20Regular,
  CircleShadow20Regular,
  Color20Regular,
  PaintBucket20Regular,
  Ruler20Regular,
  SquareHint20Regular,
  TextFont20Regular,
  TextFontSize20Regular
} from "@fluentui/react-icons"
import type { ReactElement } from "react"
import type { StyleChange } from "../../../../../../../review/model.ts"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useStyleChangeRowStyles } from "./StyleChangeRow.styles.ts"
import { StyleValue } from "./StyleValue.tsx"

export interface StyleChangeRowProps {
  style: StyleChange
}

const ICONS = new Map(
  Object.entries({
    "Border color": <BorderAll20Regular />,
    "Corner radius": <SquareHint20Regular />,
    "Fill color": <PaintBucket20Regular />,
    "Focus outline": <CircleShadow20Regular />,
    Height: <Ruler20Regular />,
    "Side padding": <Ruler20Regular />,
    Text: <TextFont20Regular />,
    "Text color": <Color20Regular />,
    "Text size": <TextFontSize20Regular />,
    Width: <Ruler20Regular />
  } satisfies Record<string, ReactElement>)
)

export function StyleChangeRow({ style: { property, from, to, part } }: StyleChangeRowProps) {
  const classes = useStyleChangeRowStyles()

  return (
    <div className={classes.row}>
      <span className={classes.icon}>{ICONS.get(property) ?? <SquareHint20Regular />}</span>
      <div className={classes.words}>
        <span className={classes.property}>
          <Body1>{property}</Body1>
          {part && <Quiet isSmall>{part}</Quiet>}
        </span>
        <span className={classes.values}>
          <StyleValue value={from} isOld />
          <ChevronRight20Regular fontSize={14} className={classes.arrow} />
          <StyleValue value={to} />
        </span>
      </div>
    </div>
  )
}
