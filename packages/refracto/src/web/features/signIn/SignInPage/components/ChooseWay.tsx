import { Link } from "@fluentui/react-components"
import { useGetSignInWaysQuery } from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { NotWorking } from "../../components/NotWorking.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { SignInWays } from "../../components/SignInWays.tsx"
import { useSignInPageStyles } from "../SignInPage.styles.ts"

export interface ChooseWayProps {
  /** Where people get to after signing in. */
  page: string
  /** Someone came back from GitHub or Google without being signed in. */
  wasInterrupted: boolean
  onEmail: () => void
}

const SOURCE_CODE_URL = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto"

export function ChooseWay({ page, wasInterrupted, onEmail }: ChooseWayProps) {
  const classes = useSignInPageStyles()
  const { data: ways, isError, refetch } = useGetSignInWaysQuery()

  if (isError) {
    return <NotWorking onRetry={refetch} />
  }

  return (
    <SignInLayout
      title={wasInterrupted ? "Welcome to Refracto" : "See every visual change before it ships"}
      intro={wasInterrupted ? undefined : "Sign in to review and approve changes."}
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
      {wasInterrupted && <InlineMessage intent="error">You’re not signed in yet. Try again.</InlineMessage>}
      <SignInWays ways={ways} page={page} onEmail={onEmail} />
    </SignInLayout>
  )
}
