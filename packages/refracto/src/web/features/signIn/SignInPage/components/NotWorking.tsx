import { Button } from "@fluentui/react-components"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"

export interface NotWorkingProps {
  onRetry: () => void
}

export function NotWorking({ onRetry }: NotWorkingProps) {
  return (
    <SignInLayout
      title="Sign-in isn’t working right now"
      intro="Your runs and approvals are safe."
      scene={<FirstScene />}
    >
      <Button size="large" appearance="primary" onClick={onRetry}>
        Try again
      </Button>
    </SignInLayout>
  )
}
