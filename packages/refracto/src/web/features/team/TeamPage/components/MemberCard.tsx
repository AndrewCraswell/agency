import { Avatar, Button, Card, Subtitle2 } from "@fluentui/react-components"
import { plural } from "../../../../../plural.ts"
import type { ComponentSummary, TeamMember } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Thumbnail } from "../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { PLAIN_TINT, tintOf } from "../../../../shared/surfaces.ts"
import { useMemberCardStyles } from "./MemberCard.styles.ts"

export interface MemberCardProps {
  member: TeamMember
}

const MOST_PICTURES = 4

export function MemberCard({ member }: MemberCardProps) {
  const classes = useMemberCardStyles()
  const { nameOf } = useMe()
  const { person, components, minutesPerReview } = member
  const [first] = components
  const facts = [plural(components.length, "component")]

  if (minutesPerReview !== null) {
    facts.push(`${minutesPerReview} min per review`)
  }

  return (
    <Card className={classes.card}>
      <div className={classes.pictures} style={{ background: first ? tintOf(first.kind) : PLAIN_TINT }}>
        {components.slice(0, MOST_PICTURES).map((component) => (
          <ComponentPicture key={component.id} {...component} />
        ))}
      </div>
      <div className={classes.person}>
        <Avatar name={person.name} size={48} color="colorful" aria-hidden />
        <span className={classes.words}>
          <Subtitle2 as="h3" className={classes.name}>
            {nameOf(person)}
          </Subtitle2>
          <Quiet>{facts.join(", ")}</Quiet>
        </span>
      </div>
    </Card>
  )
}

type ComponentPictureProps = Pick<ComponentSummary, "id" | "kind" | "name" | "picture">

function ComponentPicture({ id, kind, name, picture }: ComponentPictureProps) {
  const classes = useMemberCardStyles()
  const link = usePageLink({ to: "/library/$componentId", params: { componentId: id } })

  return (
    <Button as="a" {...link} appearance="transparent" aria-label={name} className={classes.picture}>
      <Thumbnail picture={picture} kind={kind} width={76} height={58} />
    </Button>
  )
}
