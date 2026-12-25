import { z } from "zod"
import type { AccountProvider, AccountGateway } from "../../application/manageAccounts"
import { failure } from "../../application/ports.ts"
import { remoteId, option, health, blog, linked, accessCode, https, platformName } from "../../domain/connections.ts"
import type { Bindings } from "./auth.server"
import { ProviderError, channelTransport } from "./channelTransport.ts"
import { connectionPortals } from "./connectionPortals.server.ts"

const profile = z.object({ id: remoteId })
const resource = profile.extend({ profileId: remoteId, platform: z.string() })

const account = resource.extend({
  status: z.enum(["connected", "disconnected", "parked"]),
  platformUserId: z.string().optional(),
  username: z.string().nullish(),
  displayName: z.string().nullish(),
  isActive: z.boolean(),
  needsReconnection: z.boolean(),
  tokenExpiresAt: z.string().nullish()
})

const connection = resource.extend({
  status: z.enum(["awaiting_authorization", "awaiting_selection", "connected", "failed", "expired"]),
  error: z.object({ code: z.string(), failed: z.array(z.object({ id: z.string() })).optional() }).nullish(),
  options: z.array(option).nullish(),
  authUrl: https.nullish(),
  accessCode: accessCode.nullish()
})

const job = profile.extend({ status: z.enum(["queued", "running", "succeeded", "failed"]) })

const parked = z.object({
  results: z.array(z.object({ accountId: remoteId, result: z.enum(["parked", "unparked", "skipped"]) }))
})

type Api = ReturnType<typeof channelTransport>

async function selections(api: Api, v: z.infer<typeof connection>) {
  if (v.status !== "awaiting_selection") {
    return []
  }

  return v.platform === "googlebusiness" ? api.list("connections/" + v.id + "/options", option, {}) : (v.options ?? [])
}

function checkProfile<T extends { profileId: string }>(id: string, value: T) {
  if (value.profileId !== id) {
    throw new ProviderError("The account doesn’t belong to this workspace.", 403)
  }

  return value
}

function state(a: z.infer<typeof account>) {
  if (a.status === "parked") {
    return "Parked"
  }

  if (
    a.status === "disconnected" ||
    !a.isActive ||
    a.needsReconnection ||
    (a.tokenExpiresAt && Date.parse(a.tokenExpiresAt) <= Date.now())
  ) {
    return "Reconnect"
  }

  return "Connected"
}

export function channelProvider(
  api: Api,
  env: Bindings,
  organizationId: string,
  workspace: { id: string; name: string },
  origin: string,
  sender: string
): AccountProvider {
  return {
    async createProfile() {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify([organizationId, workspace.id]))
      )

      const externalId =
        "outstand-" + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")

      const made = await api.call(
        "profiles",
        profile,
        "POST",
        { name: workspace.name.slice(0, 80), externalId },
        externalId
      )

      return made.id
    },
    forProfile(profile) {
      const profileId = remoteId.parse(profile)
      const portals = connectionPortals(env, api, { organizationId, workspaceId: workspace.id, profileId, origin })

      return gateway(api, profileId, workspace.id, origin, portals, sender)
    }
  }
}

function gateway(
  api: Api,
  profileId: string,
  id: string,
  origin: string,
  portals: ReturnType<typeof connectionPortals>,
  sender: string
): AccountGateway {
  const fetchConnection = async (cid: string) => {
    const result = checkProfile(profileId, await api.call("connections/" + cid, connection))

    if (result.id !== cid) {
      throw new ProviderError("Connection changed.", 409)
    }

    return result
  }

  return {
    async jobStatus(id) {
      const result = await api.call("jobs/" + remoteId.parse(id), job)

      if (result.id !== id) {
        throw new ProviderError("The account doesn’t belong to this workspace.", 403)
      }

      return result.status === "queued" ? "running" : result.status
    },
    async overview(connectionId, pending) {
      const current = connectionId ? remoteId.parse(connectionId) : undefined
      let warning: string | undefined
      const rows = await api.list("accounts", account, { profileId })

      const accounts = rows.map((item) => {
        const a = checkProfile(profileId, item)

        return {
          id: a.id,
          workspaceId: id,
          name: (a.displayName || a.username || a.platform).slice(0, 150),
          platform: platformName(a.platform),
          state: pending.includes(a.id) ? "Disconnecting" : state(a),
          expiresAt:
            a.tokenExpiresAt && Number.isFinite(Date.parse(a.tokenExpiresAt))
              ? new Date(a.tokenExpiresAt).toISOString()
              : undefined
        }
      })

      const invites = await portals.list().catch((e) => {
        if (e instanceof ProviderError && e.status === 403) {
          throw e
        }

        warning = "Couldn’t refresh invitation links. Refresh to try again."

        return []
      })

      let session: z.infer<typeof connection> | undefined

      if (current) {
        try {
          session = await fetchConnection(current)
        } catch (e) {
          if (!(e instanceof ProviderError) || e.status !== 404) {
            throw e
          }

          warning = "Your connection expired. Start again."
        }
      }

      const options = session ? await selections(api, session) : []

      const attached = new Set(
        rows
          .filter((item) => item.platform === session?.platform && state(item) === "Connected")
          .map((item) => item.platformUserId)
      )

      const result = linked.parse({
        accounts,
        invites,
        options: options.map((item) => ({ ...item, connected: attached.has(item.id) })),
        pending,
        connection: session?.id,
        status: session?.status,
        warning
      })

      return result
    },
    async accountPlatform(accountId) {
      const existing = checkProfile(profileId, await api.call("accounts/" + accountId, account))

      return existing.id === accountId ? existing.platform : undefined
    },
    async complete(current, options) {
      const c = await fetchConnection(current)
      const choices = await selections(api, c)

      if (options.some((value) => !choices.some((o) => o.id === value))) {
        return failure("forbidden")
      }

      const result = checkProfile(
        profileId,
        await api.call("connections/" + current + "/complete", connection, "POST", { optionIds: options })
      )

      if (result.error?.code === "some_options_failed") {
        const failed = new Set(result.error.failed?.map((item) => item.id))

        const labels = choices
          .filter((item) => failed.has(item.id))
          .map((item) => item.name)
          .join(", ")

        return failure(
          "conflict",
          "Some accounts connected. Retry the remaining accounts" + (labels ? " (" + labels + ")" : "") + "."
        )
      }

      if (result.id !== current || result.status !== "connected") {
        return failure("conflict", "Couldn’t complete this connection.")
      }

      return { ok: true }
    },
    invite: (command) => portals.create(command, sender),
    revoke: portals.revoke,
    async connect(command) {
      const accountId = command.account
      const { platform, shop } = command
      const redirectUrl = new URL("/accounts", origin)
      redirectUrl.searchParams.set("workspaceId", id)

      const fields =
        platform === "telegram"
          ? {}
          : {
              redirectUrl: redirectUrl.href,
              reconnectAccountId: platform === "shopify" ? undefined : accountId,
              shop: platform === "shopify" ? shop : undefined
            }

      const value = checkProfile(
        profileId,
        await api.call("connections", connection, "POST", { profileId, platform, ...fields })
      )

      if (value.platform !== platform) {
        throw new ProviderError("The account doesn’t belong to this workspace.", 403)
      }

      if (["expired", "failed"].includes(value.status)) {
        throw new ProviderError("Start a new connection.", 409)
      }

      return {
        id: value.id,
        answer: { ok: true, authUrl: value.authUrl ?? undefined, code: value.accessCode ?? undefined }
      }
    },
    async disconnect(id) {
      const task = await api.call("accounts/" + id, job, "DELETE")

      if (task.status === "failed") {
        throw new ProviderError("Disconnect failed. Refresh the account and try again.", 409)
      }

      return task.id
    },
    async inspect(accountId, action) {
      const path = "accounts/" + accountId

      switch (action) {
        case "blogs": {
          const blogs = await api.list("blogs", blog, { accountId })

          if (blogs.some((item) => item.accountId !== accountId)) {
            return failure("forbidden")
          }

          return { ok: true, blogs }
        }

        case "check": {
          const probe = await api.call(path + "/health-checks", profile, "POST")

          if (probe.id !== accountId) {
            return failure("forbidden")
          }

          const report = checkProfile(
            profileId,
            await api.call(path + "/health", health.extend({ profileId: remoteId }))
          )

          if (report.id !== accountId) {
            return failure("forbidden")
          }

          return { ok: true, health: health.parse(report) }
        }

        case "park":
        case "unpark": {
          const result = await api.call(
            "accounts/" + action,
            parked,
            "POST",
            { accountIds: [accountId] },
            crypto.randomUUID()
          )

          const item = result.results.find((r) => r.accountId === accountId)

          if (!item || item.result === "skipped") {
            return failure("conflict", "This account isn’t eligible. Check your plan and refresh.")
          }

          return { ok: true }
        }
      }
    }
  }
}
