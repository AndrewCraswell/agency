import { Button } from "@fluentui/react-components"
import { CheckmarkCircle48Filled } from "@fluentui/react-icons"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useTerminalPageStyles } from "../TerminalPage.styles.ts"

export function SignedIn() {
  const classes = useTerminalPageStyles()

  return (
    <SignInLayout
      icon={<CheckmarkCircle48Filled className={classes.done} />}
      title="You’re signed in"
      intro="Go back to your terminal."
      scene={<FirstScene />}
    >
      {/* The server decides which page comes first, so the whole app has to load. */}
      <Button as="a" href="/" size="large">
        Open Refracto
      </Button>
    </SignInLayout>
  )
}
