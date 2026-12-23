import { Body1, Button, Caption1Strong, SearchBox, useArrowNavigationGroup } from "@fluentui/react-components"
import { MoreHorizontal20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import { Hint } from "../Hint/Hint.tsx"
import { Quiet } from "../Quiet/Quiet.tsx"
import { EmojiToggle } from "./components/EmojiToggle.tsx"
import { emojiGroups, findEmoji } from "./emoji.ts"
import { useEmojiPickerStyles } from "./EmojiPicker.styles.ts"

export interface EmojiPickerProps {
  /** The ones that this person already used here. */
  chosen?: readonly string[]
  /** Starts with every emoji instead of the most common ones. */
  startsWithAll?: boolean
  onPick: (character: string) => void
}

/** Six emoji to pick from right away, and the others behind the dots. */
export function EmojiPicker({ chosen = [], startsWithAll = false, onPick }: EmojiPickerProps) {
  const classes = useEmojiPickerStyles()
  const row = useArrowNavigationGroup({ axis: "horizontal" })
  const grid = useArrowNavigationGroup({ axis: "grid-linear" })
  const [showsAll, setShowsAll] = useState(startsWithAll)
  const [search, setSearch] = useState("")
  const text = search.trim()

  if (!showsAll) {
    return (
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A `fieldset` is for form fields, and these are buttons.
      <div {...row} role="group" aria-label="Often used" className={classes.often}>
        {emojiGroups[0]?.emoji.map((emoji) => (
          <EmojiToggle key={emoji.character} emoji={emoji} isOn={chosen.includes(emoji.character)} onPick={onPick} />
        ))}
        <Hint label="All emoji">
          <Button
            appearance="subtle"
            icon={<MoreHorizontal20Regular />}
            className={classes.more}
            onClick={() => setShowsAll(true)}
          />
        </Hint>
      </div>
    )
  }

  const found = findEmoji(text)
  const groups = text ? [{ name: "Found", emoji: found }] : emojiGroups

  return (
    <div className={classes.all}>
      <div className={classes.search}>
        <SearchBox
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- Someone just asked for this list, and typing narrows it down.
          autoFocus
          aria-label="Find an emoji"
          placeholder="Find an emoji"
          value={search}
          className={classes.searchBox}
          onChange={(_, { value }) => setSearch(value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && text && found[0]) {
              event.preventDefault()
              onPick(found[0].character)
            }
          }}
        />
      </div>
      <div {...grid} className={classes.list}>
        {groups.map(
          ({ name, emoji }) =>
            emoji.length > 0 && (
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A `fieldset` is for form fields, and these are buttons.
              <div key={name} role="group" aria-label={name} className={classes.group}>
                <Caption1Strong className={classes.heading}>{name}</Caption1Strong>
                <div className={classes.grid}>
                  {emoji.map((one) => (
                    <EmojiToggle
                      key={one.character}
                      emoji={one}
                      isOn={chosen.includes(one.character)}
                      onPick={onPick}
                    />
                  ))}
                </div>
              </div>
            )
        )}
        {text && found.length === 0 && (
          <output className={classes.nothing}>
            <Body1>No emoji for “{text}”</Body1>
            <Quiet isSmall>Try a shorter word.</Quiet>
          </output>
        )}
      </div>
    </div>
  )
}
