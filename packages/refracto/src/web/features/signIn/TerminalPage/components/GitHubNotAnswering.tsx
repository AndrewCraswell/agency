import { Button } from "@fluentui/react-components"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"

export interface GitHubNotAnsweringProps {
  onRetry: () => void
}

export function GitHubNotAnswering({ onRetry }: GitHubNotAnsweringProps) {
  return (
    <SignInLayout title="GitHub isn’t answering" intro="Your terminal is still signed in." scene={<FirstScene />}>
      <Button size="large" appearance="primary" onClick={onRetry}>
        Try again
      </Button>
    </SignInLayout>
  )
}
