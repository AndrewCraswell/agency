import { Laptop48Regular, PlugConnected48Regular } from "@fluentui/react-icons"
import { parseAsString, useQueryState } from "nuqs"
import { describeError } from "../../../../../shared/api/describeError.ts"
import { GITHUB, useGetAccountQuery } from "../../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { useConnectionProblem } from "../../../../../shared/hooks/useConnectionProblem.ts"
import { AccountCard } from "./AccountCard.tsx"
import { AccountsSkeleton } from "./AccountsSkeleton.tsx"
import { AzureDevOps } from "./AzureDevOps.tsx"
import { ConnectGitHub } from "./ConnectGitHub.tsx"
import { ProjectsOnGitHub } from "./ProjectsOnGitHub.tsx"

/** The accounts that Refracto saves someone's approvals with. */
export function AccountSettings() {
  const problem = useConnectionProblem()
  const [, setConnection] = useQueryState("connection", parseAsString)
  const { data: account, error, isFetching, refetch } = useGetAccountQuery()

  if (!account) {
    return error ? <AccountsProblem error={error} isRetrying={isFetching} onRetry={refetch} /> : <AccountsSkeleton />
  }

  const github = account.connections.find(({ host }) => host === GITHUB)

  return (
    <>
      {problem && (
        <InlineMessage intent="error" onDismiss={() => void setConnection(null)}>
          {problem}
        </InlineMessage>
      )}
      {github ? <AccountCard name={account.name} connection={github} /> : <ConnectGitHub />}
      {github?.state === "connected" && <ProjectsOnGitHub />}
      <AzureDevOps />
    </>
  )
}

interface AccountsProblemProps {
  error: unknown
  isRetrying: boolean
  onRetry: () => void
}

function AccountsProblem({ error, isRetrying, onRetry }: AccountsProblemProps) {
  const { isMissing, isNotImplemented } = describeError(error)

  if (isNotImplemented) {
    return (
      <Placeholder icon={<Laptop48Regular />} title="You don’t need an account here">
        On your own computer, Refracto saves what you approve in the project’s folder.
      </Placeholder>
    )
  }

  // Whoever hosts Refracto themself has people sign in with GitHub, and with nothing else.
  if (isMissing) {
    return (
      <Placeholder icon={<PlugConnected48Regular />} title="GitHub is always connected">
        Refracto saves what you approve with the account that you sign in with.
      </Placeholder>
    )
  }

  return (
    <LoadError
      subject="Your accounts"
      comfort="They’re still connected."
      error={error}
      isRetrying={isRetrying}
      onRetry={onRetry}
    />
  )
}
