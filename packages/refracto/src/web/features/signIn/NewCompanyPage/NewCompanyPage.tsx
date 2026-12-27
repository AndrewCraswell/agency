import { parseAsBoolean, parseAsString, useQueryStates } from "nuqs"
import { useGetNewCompanyOptionsQuery } from "../../../shared/api/reviewApi.ts"
import { useGetAccountQuery } from "../../../shared/api/signInApi.ts"
import { ChooseCompany } from "./components/ChooseCompany.tsx"
import { CompanyForm } from "./components/CompanyForm.tsx"
import { Invitation } from "./components/Invitation.tsx"
import { LoadingCompany } from "./components/LoadingCompany.tsx"
import { LoadProblem } from "./components/LoadProblem.tsx"

const PARAMS = {
  /** From the link that someone sent. */
  invitation: parseAsString,
  /** Someone could join a company, but wants one of their own. */
  own: parseAsBoolean.withDefault(false)
}

/** Comes right after someone's first sign-in. Everything else needs a company. */
export function NewCompanyPage() {
  const [{ invitation: invitationId, own }, setParams] = useQueryStates(PARAMS, { history: "push" })
  const { data: options, error, isFetching, refetch } = useGetNewCompanyOptionsQuery(invitationId)
  const account = useGetAccountQuery()
  const email = account.data?.email ?? null

  if (error && !options) {
    return <LoadProblem error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!options || account.isLoading) {
    return <LoadingCompany />
  }

  const { invitation, companies } = options

  if (invitation) {
    return <Invitation invitation={invitation} email={email} />
  }

  if (companies.length > 0 && !own) {
    return <ChooseCompany companies={companies} email={email} onSetUpOther={() => setParams({ own: true })} />
  }

  return <CompanyForm email={email} onJoinOther={companies.length > 0 ? () => setParams({ own: null }) : null} />
}
