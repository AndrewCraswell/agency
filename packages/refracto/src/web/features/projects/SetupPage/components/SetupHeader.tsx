import type { ProjectSetup } from "../../../../../review/model.ts"
import type { ProjectNeed } from "../../../../../review/projects.ts"
import type { WorkflowLine } from "../../../../../review/writeWorkflow.ts"
import { ProjectHeader, ProjectHeaderSkeleton } from "../../../../shared/components/ProjectHeader/ProjectHeader.tsx"
import { SetupMenu } from "./SetupMenu.tsx"

const BACK = { to: "/projects", label: "Back to projects" } as const

export interface SetupHeaderProps {
  setup: ProjectSetup
  lines: WorkflowLine[]
  need: ProjectNeed
}

/** The project's header while it waits for its first pictures. */
export function SetupHeader({ setup, lines, need }: SetupHeaderProps) {
  const { name, repository, repositoryUrl, folder } = setup

  return (
    <ProjectHeader
      back={BACK}
      name={name}
      need={need}
      repository={{ name: repository, url: repositoryUrl }}
      folder={folder}
      actions={<SetupMenu setup={setup} lines={lines} />}
    />
  )
}

export function SetupHeaderSkeleton() {
  return <ProjectHeaderSkeleton back={BACK} />
}
