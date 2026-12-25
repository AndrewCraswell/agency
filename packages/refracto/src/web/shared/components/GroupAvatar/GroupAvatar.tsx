import { Avatar, type AvatarSize } from "@fluentui/react-components"
import { PeopleTeam20Regular } from "@fluentui/react-icons"
import { squareOutline } from "../../geometry.ts"

export interface GroupAvatarProps {
  size?: AvatarSize
}

/** A group's picture is square, so that it never looks like one person. */
export function GroupAvatar({ size = 32 }: GroupAvatarProps) {
  return <Avatar aria-hidden {...squareOutline} size={size} color="brand" icon={<PeopleTeam20Regular />} />
}
