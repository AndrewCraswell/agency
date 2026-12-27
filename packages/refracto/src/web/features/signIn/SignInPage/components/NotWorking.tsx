import { Button } from "@fluentui/react-components"
import { SceneBadge } from "./SceneBadge.tsx"
import { SignInLayout } from "./SignInLayout.tsx"
import { SignInScene } from "./SignInScene.tsx"

export interface NotWorkingProps {
  onRetry: () => void
}

export function NotWorking({ onRetry }: NotWorkingProps) {
  return (
    <SignInLayout
      title="Sign-in isn’t working right now"
      intro="Your runs and approvals are safe."
      scene={
        <SignInScene>
          <SceneBadge state="offline" />
        </SignInScene>
      }
    >
      <Button size="large" appearance="primary" onClick={onRetry}>
        Try again
      </Button>
    </SignInLayout>
  )
}
