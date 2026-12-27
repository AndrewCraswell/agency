import { Button, Link, Spinner } from "@fluentui/react-components"
import { Mail20Regular } from "@fluentui/react-icons"
import { useMediaQuery, useWindowEvent } from "@mantine/hooks"
import { useState, type MouseEvent } from "react"
import { signInUrl, type SignInProvider } from "../../../../shared/api/signInApi.ts"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { isPlainClick } from "../../../../shared/isPlainClick.ts"
import { NARROW_QUERY } from "../layout.ts"
import { useSignInPageStyles } from "../SignInPage.styles.ts"
import { ComparisonPreview } from "./ComparisonPreview.tsx"
import { GoogleLogo } from "./GoogleLogo.tsx"
import { SceneBadge } from "./SceneBadge.tsx"
import { SignInLayout } from "./SignInLayout.tsx"
import { SignInScene } from "./SignInScene.tsx"

export interface ChooseWayProps {
  /** Where people get to after signing in. */
  page: string
  /** Someone came back from GitHub or Google without being signed in. */
  wasInterrupted: boolean
  onEmail: () => void
}

const SOURCE_CODE_URL = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto"

const PROVIDERS = [
  { id: "github", name: "GitHub", logo: <GitHubLogo /> },
  { id: "google", name: "Google", logo: <GoogleLogo /> }
] as const

export function ChooseWay({ page, wasInterrupted, onEmail }: ChooseWayProps) {
  const classes = useSignInPageStyles()
  const isNarrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false })
  const [leavingFor, setLeavingFor] = useState<SignInProvider | null>(null)

  // Someone who comes back with the browser's button finds the page as they left it.
  useWindowEvent("pageshow", () => setLeavingFor(null))

  function handleLeave(event: MouseEvent, provider: SignInProvider) {
    if (isPlainClick(event)) {
      setLeavingFor(provider)
    }
  }

  return (
    <SignInLayout
      title={wasInterrupted ? "Welcome to Refracto" : "See every visual change before it ships"}
      intro={wasInterrupted ? undefined : "Sign in to review and approve changes."}
      scene={pickScene({ wasInterrupted, isNarrow })}
      footer={
        <>
          Refracto’s code is public.{" "}
          <Link inline href={SOURCE_CODE_URL} target="_blank" rel="noreferrer" className={classes.link}>
            View the code
          </Link>
        </>
      }
    >
      {wasInterrupted && <InlineMessage intent="error">You’re not signed in yet. Try again.</InlineMessage>}
      <div className={classes.buttons}>
        {PROVIDERS.map(({ id, name, logo }) => (
          <Button
            key={id}
            as="a"
            href={signInUrl(id, page)}
            size="large"
            appearance={id === "github" ? "primary" : "secondary"}
            icon={leavingFor === id ? <Spinner size="tiny" aria-hidden /> : logo}
            // The browser only follows a link that is still one after the click.
            disabledFocusable={leavingFor !== null && leavingFor !== id}
            onClick={(event: MouseEvent) => handleLeave(event, id)}
          >
            {leavingFor === id ? `Opening ${name}…` : `Sign in with ${name}`}
          </Button>
        ))}
        <Button size="large" icon={<Mail20Regular />} disabledFocusable={leavingFor !== null} onClick={onEmail}>
          Sign in with email
        </Button>
      </div>
    </SignInLayout>
  )
}

function pickScene({ wasInterrupted, isNarrow }: { wasInterrupted: boolean; isNarrow: boolean }) {
  if (wasInterrupted) {
    return (
      <SignInScene>
        <SceneBadge state="notSignedIn" />
      </SignInScene>
    )
  }

  return isNarrow ? <SignInScene /> : <ComparisonPreview />
}
