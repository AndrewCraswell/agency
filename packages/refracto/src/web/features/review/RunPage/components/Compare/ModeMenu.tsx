import { Button, Menu, MenuItemRadio, MenuList, MenuPopover, MenuTrigger } from "@fluentui/react-components"
import { ChevronDown20Regular } from "@fluentui/react-icons"
import type { Shot, Verdict } from "../../../../../../review/model.ts"
import { capitalize, formatMode } from "../../../../../shared/format.ts"
import { describeShot } from "../../../../../shared/modes.ts"
import { useModeMenuStyles } from "./ModeMenu.styles.ts"

export interface ModeMenuProps {
  shots: readonly Shot[]
  current: Shot
  verdictOf: (shot: Shot) => Verdict | null
  onShot: (shot: Shot) => void
}

/** Picks a mode when the details, which show them all, are hidden. */
export function ModeMenu({ shots, current, verdictOf, onShot }: ModeMenuProps) {
  const classes = useModeMenuStyles()

  return (
    <Menu
      positioning="below-start"
      checkedValues={{ mode: [current.id] }}
      onCheckedValueChange={(_, { checkedItems }) => {
        const shot = shots.find(({ id }) => id === checkedItems[0])

        if (shot) {
          onShot(shot)
        }
      }}
    >
      <MenuTrigger disableButtonEnhancement>
        <Button appearance="subtle" icon={<ChevronDown20Regular />} iconPosition="after" className={classes.trigger}>
          {current.example ?? formatMode(current.modeName, current.modeSize)}
        </Button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {shots.map((shot) => (
            <MenuItemRadio
              key={shot.id}
              name="mode"
              value={shot.id}
              secondaryContent={capitalize(verdictOf(shot) ?? describeShot(shot))}
            >
              {shot.example ?? formatMode(shot.modeName, shot.modeSize)}
            </MenuItemRadio>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
