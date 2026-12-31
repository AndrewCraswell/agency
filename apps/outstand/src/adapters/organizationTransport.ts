import { z } from "zod"
import { SignInRequired, StaleOrganization, type OrganizationTransport } from "../application/organizationSession.ts"
import { resourcePatch } from "../application/resourcePatch.ts"
import { refreshOrder, restoreRows } from "../application/workspaceRefresh.ts"
import { organizationResponse, revisionResponse, snapshot } from "../domain/model.ts"
import { organizationHeaders, readJson } from "./httpClient.ts"

const endpoints = { review: "/api/review-decisions", metrics: "/api/metric-imports", reports: "/api/report-runs" }

export function organizationTransport(
  guest: boolean,
  unauthorized: (guest: boolean) => void,
  send: typeof fetch = fetch
): OrganizationTransport {
  return {
    async open(signal, previous, cached) {
      const headers = new Headers()

      if (previous?.validator && !guest) {
        headers.set("If-None-Match", previous.validator)

        if (cached) {
          headers.set("X-Outstand-Base", String(cached.revision))
        }
      }

      const response = await send(guest ? "/api/guest/workspace" : "/api/organization", { signal, headers })

      if (response.status === 304 && previous?.validator) {
        return
      }

      if (
        response.status === 401 ||
        (previous && response.status === 403) ||
        (guest && [403, 404, 410].includes(response.status))
      ) {
        if (!signal.aborted) {
          unauthorized(guest)
        }

        return
      }

      if (!response.ok) {
        throw new Error("Couldn’t load the workspace.")
      }

      const initial = organizationResponse
        .extend({ remindersDue: z.boolean().optional(), order: refreshOrder.optional() })
        .parse(await response.json())

      const { remindersDue, order, ...state } = initial

      if (order) {
        if (
          !cached ||
          order.revision !== cached.revision ||
          !previous?.session ||
          guest ||
          previous.session.organizationId !== state.session?.organizationId ||
          previous.session.user !== state.session.user ||
          previous.session.role !== state.session.role ||
          previous.session.access !== state.session.access ||
          state.session.role === "Member"
        ) {
          throw new Error("Reload to refresh the workspace.")
        }

        state.document = restoreRows(cached.document, state.document, order)
      }

      if (previous?.session && !state.session) {
        if (!signal.aborted) {
          unauthorized(guest)
        }

        return
      }

      if (!remindersDue || guest) {
        return { ...state, validator: response.headers.get("ETag") ?? undefined }
      }

      const updated = await send("/api/reminder-runs", { method: "POST", headers: organizationHeaders(state), signal })

      return { ...state, ...snapshot.parse(await readJson(updated)) }
    },
    async commit(account, batch) {
      const patch = resourcePatch(batch)

      const response = await send(
        "/api/organizations/" + (account.session?.organizationId ?? "sample") + patch.suffix,
        {
          method: "PATCH",
          signal: AbortSignal.timeout(30000),
          headers: { ...organizationHeaders(account), ...patch.headers },
          body: JSON.stringify(patch.body)
        }
      )

      if (response.status === 401) {
        throw new SignInRequired()
      }

      if (response.status === 409 || response.status === 412) {
        throw new StaleOrganization()
      }

      return revisionResponse.parse(await readJson(response))
    },
    async execute(account, revision, operation) {
      if (guest && operation.kind !== "review") {
        throw new Error("This link only allows reviews.")
      }

      const path = guest ? "/api/guest/review-decisions" : endpoints[operation.kind]

      const response = await send(path, {
        method: "POST",
        headers: { ...organizationHeaders(account), "Content-Type": "application/json" },
        body: JSON.stringify("data" in operation ? { ...operation.data, revision } : { revision })
      })

      return snapshot.parse(await readJson(response))
    }
  }
}
