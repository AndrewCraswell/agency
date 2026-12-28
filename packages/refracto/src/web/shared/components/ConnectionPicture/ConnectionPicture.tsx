import { mergeClasses } from "@fluentui/react-components"
import { Checkmark20Regular, Link20Regular } from "@fluentui/react-icons"
import { GitHubLogo } from "../GitHubLogo/GitHubLogo.tsx"
import { Logo } from "../Logo/Logo.tsx"
import { useConnectionPictureStyles } from "./ConnectionPicture.styles.ts"

export interface ConnectionPictureProps {
  isConnected?: boolean
  className?: string
}

/** Refracto on one side, and GitHub on the other. What goes wrong is only in the words below. */
export function ConnectionPicture({ isConnected = false, className }: ConnectionPictureProps) {
  const classes = useConnectionPictureStyles()

  return (
    <div
      aria-hidden
      className={mergeClasses(classes.picture, isConnected ? classes.connected : classes.ready, className)}
    >
      <span className={classes.place}>
        <Logo size={44} />
      </span>
      <span className={classes.line} />
      <span className={mergeClasses(classes.link, isConnected && classes.check)}>
        {isConnected ? <Checkmark20Regular /> : <Link20Regular />}
      </span>
      <span className={classes.line} />
      <span className={mergeClasses(classes.place, classes.github)}>
        <GitHubLogo size={40} />
      </span>
    </div>
  )
}
