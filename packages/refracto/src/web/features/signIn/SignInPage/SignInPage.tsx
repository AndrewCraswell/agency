import { Body1, Button, Caption1, Link, Subtitle2, Title1 } from "@fluentui/react-components"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import type { SignInProvider } from "../../../../review/source.ts"
import { useSignInMutation } from "../../../shared/api/reviewApi.ts"
import { Logo } from "../../../shared/components/Logo/Logo.tsx"
import { useAttempt } from "../../../shared/hooks/useAttempt.ts"
import { CANVAS } from "../../../shared/surfaces.ts"
import { ComparisonPreview } from "./components/ComparisonPreview.tsx"
import { GitHubLogo } from "./components/GitHubLogo.tsx"
import { MicrosoftLogo } from "./components/MicrosoftLogo.tsx"
import { useSignInPageStyles } from "./SignInPage.styles.ts"

const SOURCE_CODE_URL = "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto"

export function SignInPage() {
  const classes = useSignInPageStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const [signIn, { isLoading }] = useSignInMutation()
  useDocumentTitle("Sign in - Refracto")

  async function handleSignIn(provider: SignInProvider) {
    if (await attempt(() => signIn({ provider }).unwrap())) {
      await navigate({ to: "/runs" })
    }
  }

  return (
    <div className={classes.page} style={{ background: CANVAS }}>
      <main className={classes.main}>
        <div className={classes.brand}>
          <Logo size={28} />
          <Subtitle2>Refracto</Subtitle2>
        </div>
        <div className={classes.middle}>
          <div className={classes.words}>
            <Title1 as="h1" className={classes.title}>
              See every visual change before it ships
            </Title1>
            <Body1 className={classes.quiet}>Sign in to review and approve changes.</Body1>
          </div>
          <div className={classes.buttons}>
            <Button
              size="large"
              appearance="primary"
              icon={
                <span className={classes.microsoft}>
                  <MicrosoftLogo />
                </span>
              }
              disabledFocusable={isLoading}
              onClick={() => handleSignIn("microsoft")}
            >
              Sign in with Microsoft
            </Button>
            <Button
              size="large"
              icon={<GitHubLogo />}
              disabledFocusable={isLoading}
              onClick={() => handleSignIn("github")}
            >
              Sign in with GitHub
            </Button>
          </div>
        </div>
        <Caption1 className={classes.quiet}>
          Refracto is open source.{" "}
          <Link href={SOURCE_CODE_URL} target="_blank" rel="noreferrer" className={classes.link}>
            View the code
          </Link>
        </Caption1>
      </main>
      <ComparisonPreview />
    </div>
  )
}
