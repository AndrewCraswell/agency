import { lookup, places } from "../../domain/composeLookup.ts"
import { blog } from "../../domain/connections.ts"
import { sites, type Organization } from "../../domain/model.ts"
import type { Bindings } from "./auth.server"
import { channelTransport, ProviderError } from "./channelTransport.ts"
import { forbidden, problem, reply } from "./http.server.ts"
import { providerTransport } from "./simulation.server.ts"

export async function composeLookup(request: Request, env: Bindings, visible: Organization) {
  const parsed = lookup.safeParse(await request.json().catch(() => null))

  if (!parsed.success) {
    return problem("Check the search details and try again.")
  }

  const { workspaceId, accountId, kind } = parsed.data
  const account = visible.accounts.find((a) => a.workspaceId === workspaceId && a.id === accountId)

  if (!account || (account.state !== "Connected" && !(env.simulation && account.state === "Sample"))) {
    return forbidden()
  }

  if (!env.ZERNIO_API_KEY) {
    return problem("Connect the account to search.", 503)
  }

  const api = channelTransport(env.ZERNIO_API_KEY, providerTransport(env, fetch))

  try {
    if (parsed.data.kind === "places") {
      if (account.platform !== "TikTok") {
        return forbidden()
      }

      const params = new URLSearchParams({ query: parsed.data.query })
      const { data } = await api.call("accounts/" + accountId + "/places?" + params.toString(), places)

      return reply({ kind, places: data })
    }

    if (!sites.includes(account.platform)) {
      return forbidden()
    }

    const blogs = await api.list("blogs", blog, { accountId })

    if (blogs.some((b) => b.accountId !== accountId)) {
      return forbidden()
    }

    return reply({ kind, blogs })
  } catch (error) {
    return error instanceof ProviderError
      ? problem(error.message, error.status)
      : problem("Couldn’t load results. Try again.", 502)
  }
}
