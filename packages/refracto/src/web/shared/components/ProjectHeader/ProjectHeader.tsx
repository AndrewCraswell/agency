import { Body1, Link, Skeleton, Subtitle1 } from "@fluentui/react-components"
import { Folder20Regular } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import type { ProjectNeed } from "../../../../review/projects.ts"
import { DetailHeader, type DetailHeaderProps } from "../DetailHeader/DetailHeader.tsx"
import { GitHubLogo } from "../GitHubLogo/GitHubLogo.tsx"
import { NeedBadge } from "../ProjectBadge/ProjectBadge.tsx"
import { SkeletonLine } from "../skeletons/SkeletonLine.tsx"
import { useProjectHeaderStyles } from "./ProjectHeader.styles.ts"

export interface ProjectHeaderProps extends Pick<DetailHeaderProps, "back"> {
  name: string
  need: ProjectNeed
  /** Null on someone's own computer. */
  repository: { name: string; url: string } | null
  /** Null or empty for the top of the repository. */
  folder: string | null
  actions: ReactNode
}

/** Says which project this is, on every page until it has its first pictures. */
export function ProjectHeader({ name, need, repository, folder, ...header }: ProjectHeaderProps) {
  const classes = useProjectHeaderStyles()

  return (
    <DetailHeader
      {...header}
      title={
        <span className={classes.heading}>
          <Subtitle1 as="h1" className={classes.title}>
            {name}
          </Subtitle1>
          <NeedBadge need={need} />
        </span>
      }
      facts={
        (repository || folder) && (
          <span className={classes.facts}>
            {repository && (
              <span className={classes.fact}>
                <GitHubLogo />
                <Link href={repository.url} target="_blank" rel="noreferrer">
                  {repository.name}
                </Link>
              </span>
            )}
            {folder && (
              <span className={classes.fact}>
                <Folder20Regular />
                <Body1>{folder}</Body1>
              </span>
            )}
          </span>
        )
      }
    />
  )
}

export function ProjectHeaderSkeleton({ back }: Pick<ProjectHeaderProps, "back">) {
  const classes = useProjectHeaderStyles()

  return (
    <DetailHeader
      back={back}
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
