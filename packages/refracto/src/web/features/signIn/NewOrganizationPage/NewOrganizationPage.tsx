import { parseAsBoolean, parseAsString, useQueryStates } from "nuqs"
import { useGetNewOrganizationOptionsQuery } from "../../../shared/api/reviewApi.ts"
import { useGetAccountQuery } from "../../../shared/api/signInApi.ts"
import { ChooseOrganization } from "./components/ChooseOrganization.tsx"
import { Invitation } from "./components/Invitation.tsx"
import { LoadingOrganization } from "./components/LoadingOrganization.tsx"
import { LoadProblem } from "./components/LoadProblem.tsx"
import { OrganizationForm } from "./components/OrganizationForm.tsx"

const PARAMS = {
  /** From the link that someone sent. */
  invitation: parseAsString,
  /** Someone could join an organization, but wants one of their own. */
  own: parseAsBoolean.withDefault(false)
}

/** Comes right after someone's first sign-in. Everything else needs an organization. */
export function NewOrganizationPage() {
  const [{ invitation: invitationId, own }, setParams] = useQueryStates(PARAMS, { history: "push" })
  const { data: options, error, isFetching, refetch } = useGetNewOrganizationOptionsQuery(invitationId)
  const account = useGetAccountQuery()
  const email = account.data?.email ?? null

  if (error && !options) {
    return <LoadProblem error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!options || account.isLoading) {
    return <LoadingOrganization />
  }

  const { invitation, organizations } = options

  if (invitation) {
    return <Invitation invitation={invitation} email={email} />
  }

  if (organizations.length > 0 && !own) {
    return (
      <ChooseOrganization organizations={organizations} email={email} onSetUpOther={() => setParams({ own: true })} />
    )
  }

  return (
    <OrganizationForm email={email} onJoinOther={organizations.length > 0 ? () => setParams({ own: null }) : null} />
  )
}
