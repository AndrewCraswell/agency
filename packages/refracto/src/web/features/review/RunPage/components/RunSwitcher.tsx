import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Subtitle1 } from "@fluentui/react-components"
import { ChevronDown20Regular, Grid20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { RunSummary } from "../../../../../review/model.ts"
import { useGetRunsQuery } from "../../../../shared/api/reviewApi.ts"
import { OutcomeIcon } from "../../../../shared/components/OutcomeIcon/OutcomeIcon.tsx"
import { useRunSwitcherStyles } from "./RunSwitcher.styles.ts"

export interface RunSwitcherProps {
  run: RunSummary
}

const MOST_RUNS = 8

/** The run's name, which also opens another run. */
export function RunSwitcher({ run }: RunSwitcherProps) {
  const classes = useRunSwitcherStyles()
  const navigate = useNavigate()
  const { data: runs = [] } = useGetRunsQuery()

  return (
    <h1 className={classes.heading}>
      <Menu positioning="below-start">
        <MenuTrigger disableButtonEnhancement>
          <Button
            appearance="transparent"
            size="large"
            icon={<ChevronDown20Regular />}
            iconPosition="after"
            className={classes.trigger}
          >
            <Subtitle1 wrap={false} truncate>
              {run.title}
            </Subtitle1>
          </Button>
        </MenuTrigger>
        <MenuPopover className={classes.popover}>
          <MenuList>
            {runs
              .filter(({ id }) => id !== run.id)
              .slice(0, MOST_RUNS)
              .map(({ id, title, outcome }) => (
                <MenuItem
                  key={id}
                  icon={<OutcomeIcon outcome={outcome} />}
                  onClick={() => navigate({ to: "/runs/$runId", params: { runId: id } })}
                >
                  {title}
                </MenuItem>
              ))}
            <MenuItem icon={<Grid20Regular />} onClick={() => navigate({ to: "/runs" })}>
              All runs
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
    </h1>
  )
}
