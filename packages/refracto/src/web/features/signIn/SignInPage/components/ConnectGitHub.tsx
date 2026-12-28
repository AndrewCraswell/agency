import { Button, Card, Spinner } from "@fluentui/react-components"
import { useWindowEvent } from "@mantine/hooks"
import { useState, type MouseEvent } from "react"
import { connectOfferUrl, connectUrl } from "../../../../shared/api/signInApi.ts"
import { ConnectionPicture } from "../../../../shared/components/ConnectionPicture/ConnectionPicture.tsx"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useConnectionProblem } from "../../../../shared/hooks/useConnectionProblem.ts"
import { isPlainClick } from "../../../../shared/isPlainClick.ts"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { SignInScene } from "../../components/SignInScene.tsx"
import { useSignInWaysStyles } from "../../components/SignInWays.styles.ts"
import { useConnectGitHubStyles } from "./ConnectGitHub.styles.ts"

export interface ConnectGitHubProps {
  /** Where people get to afterwards, with or without a connected account. */
  page: string
}

/** Comes once, right after signing in with GitHub, which only tells Refracto who someone is. */
export function ConnectGitHub({ page }: ConnectGitHubProps) {
  const classes = useConnectGitHubStyles()
  const { buttons, github } = useSignInWaysStyles()
  const problem = useConnectionProblem()
  const [isLeaving, setIsLeaving] = useState(false)

  // Someone who comes back with the browser's button finds the page as they left it.
  useWindowEvent("pageshow", () => setIsLeaving(false))

  function handleLeave(event: MouseEvent) {
    if (isPlainClick(event)) {
      setIsLeaving(true)
    }
  }

  return (
    <SignInLayout
      title="One more step with GitHub"
      intro="You’re signed in. Now let Refracto save your approvals in your pull requests."
      scene={
        <SignInScene>
          <Card className={classes.card}>
            <ConnectionPicture className={classes.picture} />
          </Card>
        </SignInScene>
      }
    >
      {problem && <InlineMessage intent="error">{problem}</InlineMessage>}
      <div className={buttons}>
        <Button
          as="a"
          href={connectUrl(connectOfferUrl(page))}
          size="large"
          className={github}
          icon={isLeaving ? <Spinner size="tiny" appearance="inverted" aria-hidden /> : <GitHubLogo />}
          onClick={handleLeave}
        >
          {isLeaving ? "Opening GitHub…" : "Continue to GitHub"}
        </Button>
        <Button as="a" href={page} size="large" disabledFocusable={isLeaving}>
          Not now
        </Button>
      </div>
    </SignInLayout>
  )
}
