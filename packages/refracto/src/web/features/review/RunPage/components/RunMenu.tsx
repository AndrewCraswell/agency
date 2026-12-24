import {
  Button,
  Menu,
  MenuDivider,
  MenuGroup,
  MenuGroupHeader,
  MenuItem,
  MenuItemLink,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Subtitle1
} from "@fluentui/react-components"
import { BranchFork20Regular, BranchRequest20Regular, ChevronDown20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { RunSummary } from "../../../../../review/model.ts"
import { useGetRunsQuery } from "../../../../shared/api/reviewApi.ts"
import { OutcomeIcon } from "../../../../shared/components/OutcomeIcon/OutcomeIcon.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { formatRunTime, inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useOpenStory } from "../../../../shared/hooks/useOpenStory.ts"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import { useRunMenuStyles } from "./RunMenu.styles.ts"

export interface RunMenuProps {
  run: RunSummary
}

const MOST_RUNS = 5

/** The run's name. It opens where the run came from, and the way to another one. */
export function RunMenu({ run }: RunMenuProps) {
  const classes = useRunMenuStyles()
  const navigate = useNavigate()
  const notify = useNotify()
  const save = useSave()
  const ageOf = useAge()
  const { openStorybook } = useOpenStory(run.id)
  const { data: runs = [] } = useGetRunsQuery()
  const { id, title, branch, pullRequest, startedAt, tookMs } = run
  const others = runs.filter((other) => other.id !== id).slice(0, MOST_RUNS)

  async function handleCopy() {
    if (await save("The branch name wasn’t copied", () => navigator.clipboard.writeText(branch))) {
      notify({ title: "Branch name copied" })
    }
  }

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
              {title}
            </Subtitle1>
          </Button>
        </MenuTrigger>
        <MenuPopover className={classes.popover}>
          <Quiet isSmall className={classes.time}>
            Started {inSentence(ageOf(startedAt))}
            {tookMs !== null && `, took ${formatRunTime(tookMs)}`}
          </Quiet>
          <MenuList>
            {pullRequest?.url && (
              <MenuItemLink
                href={pullRequest.url}
                target="_blank"
                rel="noreferrer"
                icon={<BranchRequest20Regular />}
                secondaryContent={`#${pullRequest.number}`}
              >
                Open pull request
              </MenuItemLink>
            )}
            <MenuItem
              icon={<BranchFork20Regular />}
              subText={<span className={classes.branch}>{branch}</span>}
              onClick={handleCopy}
            >
              Copy branch name
            </MenuItem>
            <MenuItem icon={<StorybookLogo />} onClick={() => openStorybook()}>
              Open its Storybook
            </MenuItem>
            {others.length > 0 && (
              <>
                <MenuDivider />
                <MenuGroup>
                  <MenuGroupHeader>Other runs</MenuGroupHeader>
                  {others.map((other) => (
                    <MenuItem
                      key={other.id}
                      icon={<OutcomeIcon outcome={other.outcome} />}
                      onClick={() => navigate({ to: "/runs/$runId", params: { runId: other.id } })}
                    >
                      {other.title}
                    </MenuItem>
                  ))}
                </MenuGroup>
              </>
            )}
          </MenuList>
        </MenuPopover>
      </Menu>
    </h1>
  )
}
