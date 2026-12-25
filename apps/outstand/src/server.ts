import start from "@tanstack/react-start/server-entry"
import type { Bindings } from "./adapters/server/auth.server"
import { background } from "./adapters/server/background.server"
import { api } from "./api.server"

export default {
  async scheduled(_event: ScheduledController, env: Bindings) {
    if (import.meta.env.DEV) {
      await background(env.DB)
    }
  },
  fetch(request: Request, env: Bindings) {
    const url = new URL(request.url)

    // Zernio returns a one-time token in the URL. The Worker already stores the connection ID.
    if (request.method === "GET" && url.pathname === "/accounts" && url.searchParams.has("connect_token")) {
      const destination = new URL("/accounts", url)
      const workspaceId = url.searchParams.get("workspaceId")

      if (workspaceId) {
        destination.searchParams.set("workspaceId", workspaceId)
      }

      return new Response(null, {
        status: 303,
        headers: { Location: destination.href, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }
      })
    }

    if (url.pathname.startsWith("/api/")) {
      return api(request, env)
    }

    return start.fetch(request)
  }
}
