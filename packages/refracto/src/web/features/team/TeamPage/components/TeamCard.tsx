import { Body1, Card, CardFooter, mergeClasses, Subtitle2 } from "@fluentui/react-components"
import { plural } from "../../../../../plural.ts"
import type { TeamSummary } from "../../../../../review/model.ts"
import { AvatarStack } from "../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { CoverLink } from "../../../../shared/components/CoverLink/CoverLink.tsx"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { teamTint } from "../../../../shared/surfaces.ts"
import { useTeamCardStyles } from "./TeamCard.styles.ts"
import { TeamPictures } from "./TeamPictures.tsx"

export interface TeamCardProps {
  team: TeamSummary
}

const DESK_HEIGHT = 128

export function TeamCard({ team }: TeamCardProps) {
  const classes = useTeamCardStyles()
  const cover = useCoverLinkStyles()
  const { id, name, position, people, peopleCount, projectCount, pictures } = team

  return (
    <Card aria-label={name} focusMode="off" className={mergeClasses(cover.card, classes.card)}>
      <Desk kind={name} tint={teamTint(position)} height={DESK_HEIGHT}>
        <TeamPictures pictures={pictures} />
      </Desk>
      <CardFooter className={classes.footer}>
        <span className={classes.words}>
          <CoverLink address={{ to: "/team/$teamId", params: { teamId: id } }}>
            <Subtitle2 block wrap={false} truncate className={classes.title}>
              {name}
            </Subtitle2>
          </CoverLink>
          <Body1 className={classes.fact}>
            {projectCount === null ? "Every project" : plural(projectCount, "project")}
          </Body1>
        </span>
        <span className={classes.people}>
          <AvatarStack people={people} size={28} count={people.length} />
          <Body1 className={classes.fact}>{plural(peopleCount, "person", "people")}</Body1>
        </span>
      </CardFooter>
    </Card>
  )
}
