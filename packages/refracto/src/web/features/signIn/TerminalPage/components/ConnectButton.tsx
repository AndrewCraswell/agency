import { Button, Spinner } from "@fluentui/react-components"
import { useWindowEvent } from "@mantine/hooks"
import { useLeaveToConnectMutation } from "../../../../shared/api/signInApi.ts"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { useSignInWaysStyles } from "../../components/SignInWays.styles.ts"

export interface ConnectButtonProps {
  code: string
  isLeaving: boolean
  isDisabled: boolean
  onLeavingChange: (isLeaving: boolean) => void
  onError: <Problem>(error: Problem) => void
}

/** Leads to GitHub. It asks the server for the way first, because a link could come from another website. */
export function ConnectButton({ code, isLeaving, isDisabled, onLeavingChange, onError }: ConnectButtonProps) {
  const { github } = useSignInWaysStyles()
  const [leave] = useLeaveToConnectMutation()

  // Someone who comes back with the browser's button finds the page as they left it.
  useWindowEvent("pageshow", () => onLeavingChange(false))

  async function handleClick() {
    onLeavingChange(true)
    const { data, error } = await leave(code)

    if (data) {
      globalThis.location.assign(data.address)
    } else {
      onLeavingChange(false)
      onError(error)
    }
  }

  return (
    <Button
      size="large"
      className={github}
      icon={isLeaving ? <Spinner size="tiny" appearance="inverted" aria-hidden /> : <GitHubLogo />}
      disabledFocusable={isDisabled}
      onClick={isLeaving ? undefined : handleClick}
    >
      {isLeaving ? "Opening GitHub…" : "Connect GitHub"}
    </Button>
  )
}
