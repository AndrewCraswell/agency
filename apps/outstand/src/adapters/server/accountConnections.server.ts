import { manageAccounts } from "../../application/manageAccounts.ts"
import { actionSchema } from "../../domain/connections.ts"
import type { Organization } from "../../domain/model"
import { accountStore } from "./accountStore.server.ts"
import type { Bindings } from "./auth.server"
import { channelProvider } from "./channelProvider.server.ts"
import { ProviderError, channelTransport } from "./channelTransport.ts"
import { reply, problem, failed, forbidden } from "./http.server.ts"
import { providerTransport } from "./simulation.server.ts"

export async function connections(
  request: Request,
  organizationId: string,
  env: Bindings,
  organization: Organization,
  send: typeof fetch = fetch
) {
  const workspace = organization.workspaces.find((c) => c.id === new URL(request.url).searchParams.get("workspaceId"))

  if (!workspace || !env.ZERNIO_API_KEY) {
    return forbidden()
  }

  if (!["GET", "POST"].includes(request.method)) {
    return problem("Use GET or POST", 405)
  }

  try {
    const parsed =
      request.method === "POST" ? actionSchema.safeParse(await request.json().catch(() => null)) : undefined

    if (parsed && !parsed.success) {
      return problem("Check the platform and connection details.")
    }

    const provider = channelProvider(
      channelTransport(env.ZERNIO_API_KEY, providerTransport(env, send)),
      env,
      organizationId,
      workspace,
      new URL(request.url).origin,
      organization.displayName
    )

    const result = await manageAccounts(accountStore(env.DB, organizationId, workspace.id), provider, parsed?.data)

    if ("failure" in result) {
      return result.failure === "conflict" && result.message ? problem(result.message, 409) : failed(result)
    }

    return reply(result, parsed?.data.action === "disconnect" ? 202 : 200)
  } catch (err) {
    if (err instanceof ProviderError) {
      return problem(err.message, err.status)
    }

    return problem("Couldn’t confirm the connection. Refresh accounts before trying again.", 502)
  }
}
