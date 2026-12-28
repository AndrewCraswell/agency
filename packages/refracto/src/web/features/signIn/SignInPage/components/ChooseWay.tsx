import { Button, Link, Skeleton, SkeletonItem, Spinner } from "@fluentui/react-components"
import { Mail20Regular } from "@fluentui/react-icons"
import { useWindowEvent } from "@mantine/hooks"
import { useState, type MouseEvent } from "react"
import { signInUrl, useGetSignInWaysQuery, type SignInProvider } from "../../../../shared/api/signInApi.ts"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { isPlainClick } from "../../../../shared/isPlainClick.ts"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useSignInPageStyles } from "../SignInPage.styles.ts"
import { GoogleLogo } from "./GoogleLogo.tsx"
import { NotWorking } from "./NotWorking.tsx"

export interface ChooseWayProps {
  /** Where people get to after signing in. */
  page: string
  /** Someone came back from GitHub or Google without being signed in. */
  problem: keyof typeof PROBLEMS | null
  onEmail: () => void
}

const SOURCE_CODE_URL = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto"

const PROBLEMS = {
  interrupted: "You’re not signed in yet. Try again.",
  "no-account": "There’s no account for this email address. Ask your organization’s admin to invite you."
}

const PROVIDERS = {
  github: { name: "GitHub", logo: <GitHubLogo /> },
  google: { name: "Google", logo: <GoogleLogo /> }
}

export function ChooseWay({ page, problem, onEmail }: ChooseWayProps) {
  const classes = useSignInPageStyles()
  const { data: ways, isError, refetch } = useGetSignInWaysQuery()
  const [leavingFor, setLeavingFor] = useState<SignInProvider | null>(null)

  // Someone who comes back with the browser's button finds the page as they left it.
  useWindowEvent("pageshow", () => setLeavingFor(null))

  const isLeavingForOther = (way: SignInProvider) => leavingFor !== null && leavingFor !== way

  function handleLeave(event: MouseEvent, provider: SignInProvider) {
    if (isPlainClick(event)) {
      setLeavingFor(provider)
    }
  }

  if (isError) {
    return <NotWorking onRetry={refetch} />
  }

  return (
    <SignInLayout
      title={problem ? "Welcome to Refracto" : "See every visual change before it ships"}
      intro={problem ? undefined : "Sign in to review and approve changes."}
      scene={<FirstScene />}
      footer={
        <>
          Refracto’s code is public.{" "}
          <Link inline href={SOURCE_CODE_URL} target="_blank" rel="noreferrer" className={classes.link}>
            View the code
          </Link>
        </>
      }
    >
      {problem && <InlineMessage intent="error">{PROBLEMS[problem]}</InlineMessage>}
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
    </SignInLayout>
  )
}
