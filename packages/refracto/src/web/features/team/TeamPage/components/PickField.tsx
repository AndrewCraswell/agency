import {
  Button,
  Field,
  Tag,
  TagPicker,
  TagPickerControl,
  TagPickerGroup,
  TagPickerInput,
  TagPickerList,
  TagPickerOption
} from "@fluentui/react-components"
import type { ReactElement } from "react"
import { usePickFieldStyles } from "./PickField.styles.ts"

interface Item {
  id: string
  name: string
}

export interface PickFieldProps<Choice extends Item> {
  label: string
  placeholder: string
  text: string
  /** What fits the text. Left out while it loads. */
  found: readonly Choice[] | undefined
  chosen: readonly Choice[]
  isError: boolean
  nameOf: (choice: Choice) => string
  describePicture?: (choice: Choice) => ReactElement
  onTextChange: (text: string) => void
  onChange: (ids: readonly string[]) => void
  onRetry: () => void
}

/** How many choices the list has before someone types more. */
const MOST_CHOICES = 6

/** Collects several people or projects in one field. */
export function PickField<Choice extends Item>(props: PickFieldProps<Choice>) {
  const { label, placeholder, text, found, chosen, isError, nameOf, describePicture } = props
  const { onTextChange, onChange, onRetry } = props
  const classes = usePickFieldStyles()
  const left = found?.filter(({ id }) => !chosen.some((choice) => choice.id === id)).slice(0, MOST_CHOICES)

  if (isError && !found) {
    return (
      <Field label={label} validationMessage="The names didn’t load.">
        <Button className={classes.retry} onClick={onRetry}>
          Try again
        </Button>
      </Field>
    )
  }

  return (
    <Field label={label}>
      <TagPicker
        selectedOptions={chosen.map(({ id }) => id)}
        onOptionSelect={(_, { selectedOptions, value }) => {
          if (value) {
            onChange(selectedOptions)
            onTextChange("")
          }
        }}
      >
        <TagPickerControl>
          {chosen.length > 0 && (
            <TagPickerGroup aria-label={label}>
              {chosen.map((choice) => (
                <Tag key={choice.id} value={choice.id} media={describePicture?.(choice)}>
                  {nameOf(choice)}
                </Tag>
              ))}
            </TagPickerGroup>
          )}
          <TagPickerInput
            aria-label={label}
            placeholder={placeholder}
            value={text}
            onChange={({ target }) => onTextChange(target.value)}
          />
        </TagPickerControl>
        <TagPickerList>
          {left && left.length > 0 ? (
            left.map((choice) => (
              <TagPickerOption key={choice.id} value={choice.id} text={choice.name} media={describePicture?.(choice)}>
                {nameOf(choice)}
              </TagPickerOption>
            ))
          ) : (
            <TagPickerOption value="" text="">
              {describeEmpty(text, left !== undefined)}
            </TagPickerOption>
          )}
        </TagPickerList>
      </TagPicker>
    </Field>
  )
}

function describeEmpty(text: string, hasLoaded: boolean): string {
  if (!hasLoaded) {
    return "Loading names"
  }

  return text.trim() ? `Nothing is called “${text.trim()}”` : "Everything is already here"
}
