import { Button, Skeleton, SkeletonItem, Spinner } from "@fluentui/react-components"
import { Mail20Regular } from "@fluentui/react-icons"
import { useWindowEvent } from "@mantine/hooks"
import { useState, type MouseEvent } from "react"
import { signInUrl, type SignInProvider, type SignInWay } from "../../../shared/api/signInApi.ts"
import { GitHubLogo } from "../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { isPlainClick } from "../../../shared/isPlainClick.ts"
import { GoogleLogo } from "./GoogleLogo.tsx"
import { useSignInWaysStyles } from "./SignInWays.styles.ts"

export interface SignInWaysProps {
  /** Undefined while the server hasn't answered. */
  ways: readonly SignInWay[] | undefined
  /** Where people get to after signing in. */
  page: string
  onEmail: () => void
}

const PROVIDERS = {
  github: { name: "GitHub", logo: <GitHubLogo /> },
  google: { name: "Google", logo: <GoogleLogo /> }
}

/** A button for each way to sign in. */
export function SignInWays({ ways, page, onEmail }: SignInWaysProps) {
  const classes = useSignInWaysStyles()
  const [leavingFor, setLeavingFor] = useState<SignInProvider | null>(null)

  // Someone who comes back with the browser's button finds the page as they left it.
  useWindowEvent("pageshow", () => setLeavingFor(null))

  const isLeavingForOther = (way: SignInProvider) => leavingFor !== null && leavingFor !== way

  function handleLeave(event: MouseEvent, provider: SignInProvider) {
    if (isPlainClick(event)) {
      setLeavingFor(provider)
    }
  }

  return (
    <div className={classes.buttons}>
      {!ways && (
        <Skeleton aria-label="Loading the ways to sign in">
          <SkeletonItem size={40} />
        </Skeleton>
      )}
      {ways?.map((way) =>
        way === "email" ? (
          <Button
            key={way}
            size="large"
            icon={<Mail20Regular />}
            disabledFocusable={leavingFor !== null}
            onClick={onEmail}
          >
            Sign in with email
          </Button>
        ) : (
          <Button
            key={way}
            as="a"
            href={signInUrl(way, page)}
            size="large"
            className={way === "github" && !isLeavingForOther(way) ? classes.github : undefined}
            icon={
              leavingFor === way ? (
                <Spinner size="tiny" appearance={way === "github" ? "inverted" : "primary"} aria-hidden />
              ) : (
                PROVIDERS[way].logo
              )
            }
            // The browser only follows a link that is still one after the click.
            disabledFocusable={isLeavingForOther(way)}
            onClick={(event: MouseEvent) => handleLeave(event, way)}
          >
            {leavingFor === way ? `Opening ${PROVIDERS[way].name}…` : `Sign in with ${PROVIDERS[way].name}`}
          </Button>
        )
      )}
    </div>
  )
}
