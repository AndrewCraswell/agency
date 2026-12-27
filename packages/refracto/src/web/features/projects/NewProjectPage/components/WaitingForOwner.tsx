import { Button } from "@fluentui/react-components"
import { PersonClock24Regular } from "@fluentui/react-icons"
import { useGetNewProjectOptionsQuery } from "../../../../shared/api/reviewApi.ts"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"

export interface WaitingForOwnerProps {
  account: string
  addAccountUrl: string
  /** Null when no other account lets Refracto in. */
  onUseOther: (() => void) | null
}

const ASKS_AGAIN_MS = 30_000

/** GitHub asked an owner of the account to let Refracto in, and nobody answered yet. */
export function WaitingForOwner({ account, addAccountUrl, onUseOther }: WaitingForOwnerProps) {
  useGetNewProjectOptionsQuery(undefined, { pollingInterval: ASKS_AGAIN_MS, skipPollingIfUnfocused: true })

  return (
    <Placeholder
      icon={<PersonClock24Regular />}
      title={`Waiting for an owner of ${account}`}
      actions={
        <>
          <CopyButton
            appearance="primary"
            label="Copy a reminder"
            text={`Could you let Refracto into ${account} on GitHub? GitHub sent you my request.`}
          />
          {onUseOther ? (
            <Button onClick={onUseOther}>Use another account</Button>
          ) : (
            <Button as="a" href={addAccountUrl} target="_blank" rel="noreferrer">
              Use another account
            </Button>
          )}
        </>
      }
    >
      GitHub sent them your request. This page moves on when they agree.
    </Placeholder>
  )
}
