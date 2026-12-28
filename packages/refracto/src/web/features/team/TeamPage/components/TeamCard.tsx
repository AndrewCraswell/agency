import { Body1, Button, Card, CardFooter, Subtitle2, tokens } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../../plural.ts"
import type { TeamSummary } from "../../../../../review/model.ts"
import { AvatarStack } from "../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { teamTint } from "../../../../shared/surfaces.ts"
import { useTeamCardStyles } from "./TeamCard.styles.ts"
import { TeamPictures } from "./TeamPictures.tsx"

export interface TeamCardProps {
  team: TeamSummary
}

const DESK_HEIGHT = 128

/** A card that people can click gives its text one color. Only an inline style wins over that. */
const QUIET = { color: tokens.colorNeutralForeground2 }

export function TeamCard({ team }: TeamCardProps) {
  const classes = useTeamCardStyles()
  const navigate = useNavigate()
  const { id, name, position, people, peopleCount, projectCount, pictures } = team

  const handleOpen = () => navigate({ to: "/team/$teamId", params: { teamId: id } })

  return (
    <Card aria-label={name} focusMode="off" className={classes.card} onClick={handleOpen}>
      <Desk kind={name} tint={teamTint(position)} height={DESK_HEIGHT}>
        <TeamPictures pictures={pictures} />
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.words}>
          <Button
            appearance="transparent"
            className={classes.title}
            onClick={(event) => {
              event.stopPropagation()
              void handleOpen()
            }}
          >
            <Subtitle2 wrap={false} truncate>
              {name}
            </Subtitle2>
          </Button>
          <Body1 style={QUIET}>{projectCount === null ? "Every project" : plural(projectCount, "project")}</Body1>
        </span>
        <span className={classes.people}>
          <AvatarStack people={people} size={28} count={people.length} />
          <Body1 style={QUIET}>{plural(peopleCount, "person", "people")}</Body1>
        </span>
      </CardFooter>
    </Card>
  )
}
