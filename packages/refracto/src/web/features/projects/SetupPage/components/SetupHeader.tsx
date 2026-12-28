import { Body1, Link, Skeleton, Subtitle1 } from "@fluentui/react-components"
import { Folder20Regular } from "@fluentui/react-icons"
import type { ProjectSetup } from "../../../../../review/model.ts"
import type { ProjectNeed } from "../../../../../review/projects.ts"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { NeedBadge } from "../../../../shared/components/ProjectBadge/ProjectBadge.tsx"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import type { WorkflowLine } from "../workflow/writeWorkflow.ts"
import { useSetupHeaderStyles } from "./SetupHeader.styles.ts"
import { SetupMenu } from "./SetupMenu.tsx"

const BACK = { to: "/projects", label: "Back to projects" } as const

export interface SetupHeaderProps {
  setup: ProjectSetup
  lines: WorkflowLine[]
  need: ProjectNeed
}

/** Says which project this is, on every page until it has its first pictures. */
export function SetupHeader({ setup, lines, need }: SetupHeaderProps) {
  const classes = useSetupHeaderStyles()

  return (
    <DetailHeader
      back={BACK}
      title={
        <span className={classes.heading}>
          <Subtitle1 as="h1" className={classes.title}>
            {setup.name}
          </Subtitle1>
          <NeedBadge need={need} />
        </span>
      }
      facts={
        <span className={classes.facts}>
          <span className={classes.fact}>
            <GitHubLogo />
            <Link href={setup.repositoryUrl} target="_blank" rel="noreferrer">
              {setup.repository}
            </Link>
          </span>
          {setup.folder && (
            <span className={classes.fact}>
              <Folder20Regular />
              <Body1>{setup.folder}</Body1>
            </span>
          )}
        </span>
      }
      actions={<SetupMenu setup={setup} lines={lines} />}
    />
  )
}

export function SetupHeaderSkeleton() {
  const classes = useSetupHeaderStyles()

  return (
    <DetailHeader
      back={BACK}
      title={
        <Skeleton aria-label="Loading the project" className={classes.loadingTitle}>
          <SkeletonLine width="240px" height={20} />
        </Skeleton>
      }
      facts={
        <Skeleton aria-hidden className={classes.loadingFacts}>
          <SkeletonLine width="320px" height={12} />
        </Skeleton>
      }
    />
  )
}
