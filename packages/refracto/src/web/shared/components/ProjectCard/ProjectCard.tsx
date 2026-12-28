import { Body1, Button, Card, CardFooter, Subtitle2, tokens } from "@fluentui/react-components"
import { Clock20Regular, Image20Regular } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import { plural } from "../../../../plural.ts"
import type { ProjectSummary } from "../../../../review/model.ts"
import { useAge } from "../../hooks/useAge.ts"
import { useOpenProject } from "../../hooks/useOpenProject.ts"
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

/** A card that people can click gives its text one color. Only an inline style wins over that. */
const QUIET = { color: tokens.colorNeutralForeground2 }

export function ProjectCard({ project, tint, badge }: ProjectCardProps) {
  const classes = useProjectCardStyles()
  const openProject = useOpenProject()
  const ageOf = useAge()
  const { name, pictures, storyCount, newestRun } = project

  const handleOpen = () => openProject(project)

  return (
    <Card aria-label={name} focusMode="off" className={classes.card} onClick={handleOpen}>
      <Desk kind={name} tint={tint} height={DESK_HEIGHT}>
        <ProjectPictures pictures={pictures} />
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.line}>
          <Button
            appearance="transparent"
            className={classes.title}
            onClick={(event) => {
              event.stopPropagation()
              handleOpen()
            }}
          >
            <Subtitle2 wrap={false} truncate>
              {name}
            </Subtitle2>
          </Button>
          {badge === undefined ? <ProjectBadge project={project} /> : badge}
        </span>
        <span className={classes.line}>
          <Body1 className={classes.fact} style={QUIET}>
            <Image20Regular />
            {storyCount === null ? "No stories yet" : plural(storyCount, "story", "stories")}
          </Body1>
          <Body1 className={classes.fact} style={QUIET}>
            <Clock20Regular aria-label={newestRun ? "Last run" : undefined} />
            {newestRun ? ageOf(newestRun.startedAt) : "No run yet"}
          </Body1>
        </span>
      </CardFooter>
    </Card>
  )
}
