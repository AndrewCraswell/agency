import {
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Subtitle1
} from "@fluentui/react-components"
import { BranchFork20Regular, ChevronDown20Regular, Link20Regular } from "@fluentui/react-icons"
import { useRouter } from "@tanstack/react-router"
import type { RunSummary } from "../../../../../review/model.ts"
import { FactList } from "../../../../shared/components/FactList/FactList.tsx"
import { StorybookIcon } from "../../../../shared/components/StorybookIcon/StorybookIcon.tsx"
import { formatRunTime } from "../../../../shared/format.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useOpenStory } from "../../../../shared/hooks/useOpenStory.ts"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import { useRunMenuStyles } from "./RunMenu.styles.ts"

export interface RunMenuProps {
  run: RunSummary
}

/** The run's name. It opens the facts that people rarely need, and what to do with the whole run. */
export function RunMenu({ run }: RunMenuProps) {
  const classes = useRunMenuStyles()
  const router = useRouter()
  const notify = useNotify()
  const save = useSave()
  const { storybookProblem, openStorybook } = useOpenStory(run.id)
  const { id, title, branch, comparedWith, browser, tookMs } = run
  const facts = [
    { term: "Branch", value: branch },
    { term: "Compared with", value: comparedWith },
    { term: "Browser", value: browser },
    { term: "Capture time", value: tookMs === null ? null : formatRunTime(tookMs) }
  ]

  async function copy(name: string, text: string) {
    if (await save(`The ${name} wasn’t copied`, () => navigator.clipboard.writeText(text))) {
      notify({ title: `${name === "link" ? "Link" : "Branch name"} copied` })
    }
  }

  function handleCopyLink() {
    const { href } = router.buildLocation({ to: "/runs/$runId", params: { runId: id } })
    void copy("link", new URL(href, window.location.origin).href)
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
          <div className={classes.facts}>
            <FactList facts={facts.flatMap(({ term, value }) => (value === null ? [] : { term, value }))} />
          </div>
          <MenuList>
            <MenuDivider />
            <MenuItem
              icon={<StorybookIcon />}
              disabled={storybookProblem !== null}
              subText={storybookProblem ?? undefined}
              onClick={() => openStorybook()}
            >
              Open Storybook
            </MenuItem>
            <MenuItem icon={<BranchFork20Regular />} onClick={() => copy("branch name", branch)}>
              Copy branch name
            </MenuItem>
            <MenuItem icon={<Link20Regular />} onClick={handleCopyLink}>
              Copy link
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
    </h1>
  )
}
