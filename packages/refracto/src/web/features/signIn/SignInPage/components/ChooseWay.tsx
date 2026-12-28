import { Link } from "@fluentui/react-components"
import { useGetSignInWaysQuery } from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { NotWorking } from "../../components/NotWorking.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { SignInWays } from "../../components/SignInWays.tsx"
import { SIGN_IN_PROBLEMS, type SignInProblem } from "../../signInProblems.ts"
import { useSignInPageStyles } from "../SignInPage.styles.ts"

export interface ChooseWayProps {
  /** Where people get to after signing in. */
  page: string
  /** Someone came back from GitHub or Google without being signed in. */
  problem: SignInProblem | null
  onEmail: () => void
}

const SOURCE_CODE_URL = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto"

export function ChooseWay({ page, problem, onEmail }: ChooseWayProps) {
  const classes = useSignInPageStyles()
  const { data: ways, isError, refetch } = useGetSignInWaysQuery()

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
      {problem && <InlineMessage intent="error">{SIGN_IN_PROBLEMS[problem]}</InlineMessage>}
      <SignInWays ways={ways} page={page} onEmail={onEmail} />
    </SignInLayout>
  )
}
