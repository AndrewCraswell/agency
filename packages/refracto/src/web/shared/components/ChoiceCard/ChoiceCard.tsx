import { mergeClasses, Radio } from "@fluentui/react-components"
import { useChoiceCardStyles } from "./ChoiceCard.styles.ts"
import { ChoiceLabel, type ChoiceLabelProps } from "./ChoiceLabel.tsx"

export interface ChoiceCardProps extends ChoiceLabelProps {
  value: string
  isChosen: boolean
}

/** One choice in a `RadioGroup`, with more to say than its name. */
export function ChoiceCard({ value, isChosen, ...label }: ChoiceCardProps) {
  const classes = useChoiceCardStyles()

  return (
    <Radio
      value={value}
      className={mergeClasses(classes.card, isChosen && classes.chosen)}
      label={{ className: classes.labelSlot, children: <ChoiceLabel {...label} /> }}
    />
  )
}
