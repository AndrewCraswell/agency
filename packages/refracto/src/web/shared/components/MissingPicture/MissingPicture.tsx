import { tokens } from "@fluentui/react-components"
import { ImageOff48Regular } from "@fluentui/react-icons"

export interface MissingPictureProps {
  size?: number
}

/** Takes the place of a picture that was never taken, so that the space doesn't look broken. */
export function MissingPicture({ size = 32 }: MissingPictureProps) {
  return <ImageOff48Regular aria-hidden fontSize={size} color={tokens.colorNeutralForeground3} />
}
