import { Avatar } from "@fluentui/react-components"
import { Mail20Regular } from "@fluentui/react-icons"

export interface PersonPictureProps {
  /** Null for someone who hasn't accepted their invitation yet. */
  name: string | null
}

export function PersonPicture({ name }: PersonPictureProps) {
  return name ? (
    <Avatar aria-hidden name={name} size={40} color="colorful" />
  ) : (
    <Avatar aria-hidden icon={<Mail20Regular />} size={40} />
  )
}
