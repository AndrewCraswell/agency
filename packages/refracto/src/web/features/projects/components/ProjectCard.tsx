import { Body1, Button, Card, CardFooter, Subtitle2, tokens } from "@fluentui/react-components"
import { Clock20Regular, Image20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../plural.ts"
import type { ProjectSummary } from "../../../../review/model.ts"
import { remainingFeatures } from "../../../../review/notImplemented.ts"
import { Desk } from "../../../shared/components/Desk/Desk.tsx"
import { ProjectBadge } from "../../../shared/components/ProjectBadge/ProjectBadge.tsx"
import { useAge } from "../../../shared/hooks/useAge.ts"
import { useNotify } from "../../../shared/hooks/useNotify.tsx"
import { useProjectCardStyles } from "./ProjectCard.styles.ts"
import { ProjectPictures } from "./ProjectPictures.tsx"

export interface ProjectCardProps {
  project: ProjectSummary
  /** The color of its team. */
  tint?: string
}

const DESK_HEIGHT = 128

/** A card that people can click gives its text one color. Only an inline style wins over that. */
const QUIET = { color: tokens.colorNeutralForeground2 }

export function ProjectCard({ project, tint }: ProjectCardProps) {
  const classes = useProjectCardStyles()
  const navigate = useNavigate()
  const notify = useNotify()
  const ageOf = useAge()
  const { name, pictures, storyCount, newestRun, isOpen } = project

  function handleOpen() {
    if (isOpen) {
      void navigate({ to: "/runs" })
    } else {
      notify({ title: remainingFeatures.otherProjects, intent: "info" })
    }
  }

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
          <ProjectBadge project={project} />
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
