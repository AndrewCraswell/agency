import { Popover, PopoverSurface, PopoverTrigger, Tooltip, type TooltipProps } from "@fluentui/react-components"
import { useState } from "react"
import { useEmojiMenuStyles } from "./EmojiMenu.styles.ts"
import { EmojiPicker, type EmojiPickerProps } from "./EmojiPicker.tsx"

export interface EmojiMenuProps extends EmojiPickerProps {
  label: string
  /** The button that opens it. */
  children: TooltipProps["children"]
}

export function EmojiMenu({ label, children, onPick, ...picker }: EmojiMenuProps) {
  const classes = useEmojiMenuStyles()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Popover
      trapFocus
      open={isOpen}
      positioning={{
        position: "below",
        align: "end",
        fallbackPositions: ["above-end", "below-start", "above-start"]
      }}
      onOpenChange={(_, { open }) => setIsOpen(open)}
    >
      <PopoverTrigger disableButtonEnhancement>
        <Tooltip content={label} relationship="label">
          {children}
        </Tooltip>
      </PopoverTrigger>
      <PopoverSurface aria-label={label} className={classes.surface}>
        <EmojiPicker
          {...picker}
          onPick={(character) => {
            setIsOpen(false)
            onPick(character)
          }}
        />
      </PopoverSurface>
    </Popover>
  )
}
