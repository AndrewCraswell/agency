import { Body1Strong } from "@fluentui/react-components"
import type { Mention } from "../../../../../review/model.ts"
import { useGetGroupQuery } from "../../../api/reviewApi.ts"
import { GroupAvatar } from "../../GroupAvatar/GroupAvatar.tsx"
import { PersonLabel } from "../../PersonLabel/PersonLabel.tsx"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { CardPlaceholder } from "./CardPlaceholder.tsx"
import { useGroupCardStyles } from "./GroupCard.styles.ts"

export interface GroupCardProps {
  group: Mention
}

const MOST_MEMBERS = 5

export function GroupCard({ group }: GroupCardProps) {
  const classes = useGroupCardStyles()
  const { data, isError, isFetching, refetch } = useGetGroupQuery(group.id)

  if (!data) {
    return <CardPlaceholder hasFailed={isError && !isFetching} onRetry={refetch} />
  }

  const { name, memberCount, members } = data
  const shown = members.slice(0, MOST_MEMBERS)

  return (
    <div className={classes.root}>
      <span className={classes.heading}>
        <GroupAvatar size={36} />
        <span className={classes.words}>
          <Body1Strong>{name}</Body1Strong>
          <Quiet>{memberCount} people</Quiet>
        </span>
      </span>
      <span className={classes.members}>
        {shown.map((person) => (
          <PersonLabel key={person.id} person={person} />
        ))}
        {memberCount > shown.length && <Quiet>and {memberCount - shown.length} more</Quiet>}
      </span>
    </div>
  )
}
