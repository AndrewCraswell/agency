import { Body1, Card, CardFooter, Link, mergeClasses, Subtitle2 } from "@fluentui/react-components"
import { Clock20Regular, Image20Regular } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import { plural } from "../../../../plural.ts"
import type { ProjectSummary } from "../../../../review/model.ts"
import { useAge } from "../../hooks/useAge.ts"
import { useProjectLink } from "../../hooks/useProjectLink.ts"
import { useCoverLinkStyles } from "../CoverLink/CoverLink.styles.ts"
import { Desk } from "../Desk/Desk.tsx"
import { ProjectBadge } from "../ProjectBadge/ProjectBadge.tsx"
import { useProjectCardStyles } from "./ProjectCard.styles.ts"
import { ProjectPictures } from "./ProjectPictures.tsx"

export interface ProjectCardProps {
  project: ProjectSummary
  /** The color of its team. */
  tint?: string
  /** Stands beside the name. Left out, it says what the project needs. */
  badge?: ReactNode
}

const DESK_HEIGHT = 128

export function ProjectCard({ project, tint, badge }: ProjectCardProps) {
  const classes = useProjectCardStyles()
  const cover = useCoverLinkStyles()
  const link = useProjectLink(project)
  const ageOf = useAge()
  const { name, pictures, storyCount, newestRun } = project

  return (
    <Card aria-label={name} focusMode="off" className={mergeClasses(cover.card, classes.card)}>
      <Desk kind={name} tint={tint} height={DESK_HEIGHT}>
        <ProjectPictures pictures={pictures} />
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.line}>
          <Link {...link} className={cover.link}>
            <Subtitle2 block wrap={false} truncate className={classes.title}>
              {name}
            </Subtitle2>
          </Link>
          {badge === undefined ? <ProjectBadge project={project} /> : badge}
        </span>
        <span className={classes.line}>
          <Body1 className={classes.fact}>
            <Image20Regular />
            {storyCount === null ? "No stories yet" : plural(storyCount, "story", "stories")}
          </Body1>
          <Body1 className={classes.fact}>
            <Clock20Regular aria-label={newestRun ? "Last run" : undefined} />
            {newestRun ? ageOf(newestRun.startedAt) : "No run yet"}
          </Body1>
        </span>
      </CardFooter>
    </Card>
  )
}
