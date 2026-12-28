import {
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuItemLink,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from "@fluentui/react-components"
import {
  ArrowDownload20Regular,
  Delete20Regular,
  Link20Regular,
  MoreHorizontal20Regular,
  Settings20Regular
} from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { useState } from "react"
import type { ProjectSetup } from "../../../../../review/model.ts"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { WORKFLOW_PATH } from "../../../../../review/workflowPath.ts"
import { joinLines, type WorkflowLine } from "../../../../../review/writeWorkflow.ts"
import { DeleteProjectDialog } from "../../../../shared/components/DeleteProjectDialog/DeleteProjectDialog.tsx"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"

export interface SetupMenuProps {
  setup: ProjectSetup
  lines: WorkflowLine[]
}

/** What few people need while they set up a project. */
export function SetupMenu({ setup, lines }: SetupMenuProps) {
  const notify = useNotify()
  const clipboard = useClipboard()
  const [isDeleting, setIsDeleting] = useState(false)

  function handleCopyLink() {
    clipboard.copy(globalThis.location.href)
    notify({ title: "Link copied", intent: "success" })
  }

  return (
    <>
      <Menu positioning="below-end">
        <MenuTrigger disableButtonEnhancement>
          <Tooltip content="More" relationship="label">
            <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
          </Tooltip>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <MenuItemLink
              icon={<ArrowDownload20Regular />}
              href={`data:text/yaml;charset=utf-8,${encodeURIComponent(joinLines(lines))}`}
              download={WORKFLOW_PATH.split("/").at(-1)}
            >
              Download the file
            </MenuItemLink>
            <MenuItem icon={<Link20Regular />} onClick={handleCopyLink}>
              Copy link to this page
            </MenuItem>
            <MenuItem
              icon={<Settings20Regular />}
              onClick={() => notify({ title: remainingFeatures.nameAndFolder, intent: "info" })}
            >
              Name and folder
            </MenuItem>
            <MenuDivider />
            <MenuItem icon={<Delete20Regular />} onClick={() => setIsDeleting(true)}>
              Delete project
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
      {isDeleting && <DeleteProjectDialog project={setup} onClose={() => setIsDeleting(false)} />}
    </>
  )
}
