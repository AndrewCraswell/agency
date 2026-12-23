import { Body1, Card, mergeClasses } from "@fluentui/react-components"
import { CheckmarkCircle20Filled } from "@fluentui/react-icons"
import { useId, type ReactNode } from "react"
import { usePictureChoicesStyles } from "./PictureChoices.styles.ts"

export interface PictureChoicesProps<Value extends string> {
  label: string
  value: Value
  choices: readonly { value: Value; label: string; picture: ReactNode }[]
  pictureHeight: number
  /** Sets the columns. */
  className?: string
  onChange: (value: Value) => void
}

/** A few choices, each with a picture of what it does. One of them is always chosen. */
export function PictureChoices<Value extends string>(props: PictureChoicesProps<Value>) {
  const { label, value, choices, pictureHeight, className, onChange } = props
  const classes = usePictureChoicesStyles()
  const name = useId()

  return (
    <div role="radiogroup" aria-label={label} className={mergeClasses(classes.choices, className)}>
      {choices.map((choice) => {
        const isChosen = choice.value === value

        return (
          <Card
            key={choice.value}
            role="presentation"
            selected={isChosen}
            checkbox={{ type: "radio", name, value: choice.value, "aria-label": choice.label }}
            className={mergeClasses(classes.choice, isChosen && classes.chosen)}
            onSelectionChange={() => onChange(choice.value)}
          >
            <div aria-hidden className={classes.picture} style={{ height: pictureHeight }}>
              {choice.picture}
              {isChosen && <CheckmarkCircle20Filled className={classes.check} />}
            </div>
            <span className={classes.words}>
              <Body1 truncate wrap={false} className={isChosen ? classes.chosenLabel : undefined}>
                {choice.label}
              </Body1>
            </span>
          </Card>
        )
      })}
    </div>
  )
}
