import { Badge, Body1, Button, Card, CardFooter, Subtitle2 } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { ProjectSummary } from "../../../../../review/model.ts"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { describeActivity } from "../ProjectsPage.utils.ts"
import { useProjectCardStyles } from "./ProjectCard.styles.ts"
import { ProjectPictures } from "./ProjectPictures.tsx"

export interface ProjectCardProps {
  project: ProjectSummary
}

const DESK_HEIGHT = 168

export function ProjectCard({ project }: ProjectCardProps) {
  const classes = useProjectCardStyles()
  const navigate = useNavigate()
  const notify = useNotify()
  const ageOf = useAge()
  const { name, repository, folder, pictures, newestRun, waiting, isOpen } = project
  const place = [repository, folder].filter(Boolean).join(", ")

  function handleOpen() {
    if (isOpen) {
      void navigate({ to: "/runs" })
    } else {
      notify({ title: remainingFeatures.otherProjects, intent: "info" })
    }
  }

  return (
    <Card aria-label={name} focusMode="off" className={classes.card} onClick={handleOpen}>
      <Desk kind={name} height={DESK_HEIGHT}>
        <ProjectPictures pictures={pictures} />
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.heading}>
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
          <span className={classes.status}>
            {newestRun ? (
              <OutcomeBadge outcome={waiting ? "review" : newestRun.outcome} />
            ) : (
              <Badge appearance="tint" size="large" color="informative">
                Setting up
              </Badge>
            )}
          </span>
        </span>
        {place && <Quiet isTruncated>{place}</Quiet>}
        <Body1>{describeActivity(project, ageOf)}</Body1>
      </CardFooter>
    </Card>
  )
}
