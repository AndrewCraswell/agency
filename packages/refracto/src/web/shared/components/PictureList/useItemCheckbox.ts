import { mergeClasses, type ListItemProps } from "@fluentui/react-components"
import type { KeyboardEventHandler } from "react"
import { useItemCheckboxStyles } from "./useItemCheckbox.styles.ts"

/** Lets people pick an item, so that they can do something with several at once. */
export interface ItemSelection {
  /** Mixed where an item stands for several, and only some of them are selected. */
  isSelected: boolean | "mixed"
  onSelect: (isSelected: boolean) => void
}

interface ItemProps {
  checkmark?: ListItemProps["checkmark"]
  onKeyDown?: KeyboardEventHandler<HTMLLIElement>
}

/** The checkbox over an item's picture. The space bar selects the item too, and Enter still opens it. */
export function useItemCheckbox(
  name: string,
  selection: ItemSelection | undefined
): { itemProps: ItemProps; selectedClass: string | undefined } {
  const classes = useItemCheckboxStyles()

  if (!selection) {
    return { itemProps: {}, selectedClass: undefined }
  }

  const { isSelected, onSelect } = selection
  const itemProps: ItemProps = {
    checkmark: {
      checked: isSelected,
      "aria-label": `Select ${name}`,
      className: classes.checkbox,
      indicator: { className: mergeClasses(classes.indicator, isSelected !== true && classes.emptyIndicator) },
      onChange: (_, { checked }) => onSelect(checked === true)
    },
    onKeyDown(event) {
      if (event.key === " " && event.target === event.currentTarget) {
        // Keeps the list where it is, and the item closed.
        event.preventDefault()
        onSelect(isSelected !== true)
      }
    }
  }

  return { itemProps, selectedClass: isSelected === true ? classes.selected : undefined }
}
