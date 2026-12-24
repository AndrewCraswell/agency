import {
  Caption1,
  Caption1Strong,
  mergeClasses,
  Toolbar,
  ToolbarRadioButton,
  ToolbarRadioGroup,
  Tooltip
} from "@fluentui/react-components"
import type { CompareView } from "../../state/preferences.ts"
import { views } from "./views.tsx"
import { useViewSwitchStyles } from "./ViewSwitch.styles.ts"

export interface ViewSwitchProps {
  /** Null while the page shows something other than a comparison. */
  view: CompareView | null
  onChange: (view: CompareView) => void
}

/** One choice out of four, icons only. Pointing at one says what it does. */
export function ViewSwitch({ view: current, onChange }: ViewSwitchProps) {
  const classes = useViewSwitchStyles()

  return (
    <Toolbar
      aria-label="Compare"
      checkedValues={{ view: current ? [current] : [] }}
      className={classes.toolbar}
      onCheckedValueChange={(_, { checkedItems }) => {
        const choice = views.find(({ view }) => view === checkedItems[0])

        if (choice) {
          onChange(choice.view)
        }
      }}
    >
      <ToolbarRadioGroup data-custom="view switch" aria-label="How to compare" className={classes.group}>
        {views.map(({ view, label, icon, key, description }) => (
          <Tooltip
            key={view}
            relationship="description"
            content={
              <span className={classes.tip}>
                <Caption1Strong>
                  {label} ({key})
                </Caption1Strong>
                <Caption1>{description}</Caption1>
              </span>
            }
          >
            <ToolbarRadioButton
              name="view"
              value={view}
              aria-label={label}
              icon={icon}
              appearance="subtle"
              className={mergeClasses(view === current && classes.current)}
            />
          </Tooltip>
        ))}
      </ToolbarRadioGroup>
    </Toolbar>
  )
}
