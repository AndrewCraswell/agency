import { ToggleButton } from "@fluentui/react-components"
import { Hint } from "../../Hint/Hint.tsx"
import type { Emoji } from "../emoji.ts"
import { useEmojiToggleStyles } from "./EmojiToggle.styles.ts"

export interface EmojiToggleProps {
  emoji: Emoji
  isOn: boolean
  onPick: (character: string) => void
}

export function EmojiToggle({ emoji: { character, name }, isOn, onPick }: EmojiToggleProps) {
  const classes = useEmojiToggleStyles()

  return (
    <Hint label={name}>
      <ToggleButton appearance="subtle" checked={isOn} className={classes.toggle} onClick={() => onPick(character)}>
        {character}
      </ToggleButton>
    </Hint>
  )
}
