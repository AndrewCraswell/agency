import type { NewProjectOptions } from "../../../../../review/model.ts"
import { useNewProjectChoice } from "../useNewProjectChoice.ts"
import { AddAccount } from "./AddAccount.tsx"
import { AskAdmin } from "./AskAdmin.tsx"
import { ConnectCode } from "./ConnectCode.tsx"
import { NewProjectSteps } from "./NewProjectSteps.tsx"
import { WaitingForOwner } from "./WaitingForOwner.tsx"

export interface NewProjectStartProps {
  options: NewProjectOptions
}

/** Shows what is missing before someone can choose a repository, one thing at a time. */
export function NewProjectStart({ options }: NewProjectStartProps) {
  const { organizations, isConnected, accounts, addAccountUrl } = options
  const { accountId, chooseAccount } = useNewProjectChoice()
  const ownOrganizations = organizations.filter(({ canCreate }) => canCreate)
  const ready = accounts.find(({ isWaiting }) => !isWaiting)
  const account = accounts.find(({ id }) => id === accountId) ?? ready ?? accounts[0]

  if (ownOrganizations.length === 0) {
    return <AskAdmin organization={organizations[0]?.name ?? null} />
  }

  if (!isConnected) {
    return <ConnectCode />
  }

  if (!account) {
    return <AddAccount url={addAccountUrl} />
  }

  if (account.isWaiting) {
    return (
      <WaitingForOwner
        account={account.name}
        addAccountUrl={addAccountUrl}
        onUseOther={ready ? () => chooseAccount(ready.id) : null}
      />
    )
  }

  return <NewProjectSteps account={account} accounts={accounts} organizations={ownOrganizations} />
}
