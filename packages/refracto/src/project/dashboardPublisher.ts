import { omit } from "es-toolkit"
import { imagesIn, runsIn } from "../adapters/objectStorage.ts"
import { storybookUpload } from "../adapters/storybookUpload.ts"
import type { ObjectStore, ObjectVersion } from "../contracts/objectStore.ts"
import { contentTypeOf } from "../engine/contentTypes.ts"
import { proveRun } from "../farm/proveRun.ts"
import { dashboardAddress } from "../reviewAddress.ts"
import type { ResolvedConfig } from "./config.ts"

/** A publisher never opens the customer's bucket. The dashboard resolves the project from the signed audience. */
export function dashboardEndpoint(address: string, folder: string, action: "capture" | "publish") {
  const base = dashboardAddress(address)

  if (!base) {
    throw new Error("Use the HTTPS dashboard address, including the project path for a shared dashboard.")
  }

  const endpoint = new URL(base + "/api/" + action)
  endpoint.searchParams.set("folder", folder)

  return endpoint
}

export function dashboardPublisher(address: string, folder: string, run: string, proof = proveRun(address)) {
  const endpoint = dashboardEndpoint(address, folder, "publish")
  endpoint.searchParams.set("run", run)

  async function send(method: string, key: string, params: Record<string, string> = {}, body?: Uint8Array) {
    const target = new URL(endpoint)
    target.searchParams.set("key", key)

    for (const [name, value] of Object.entries(params)) {
      target.searchParams.set(name, value)
    }

    const response = await fetch(target, {
      method,
      redirect: "error",
      headers: { authorization: "Bearer " + (await proof()) },
      ...(body && { body: Buffer.from(body) })
    })

    if (
      response.status === 404 &&
      (method === "GET" || method === "HEAD") &&
      response.headers.has("x-refracto-missing")
    ) {
      return null
    }

    if (!response.ok || response.headers.get("x-refracto-publish") !== "1") {
      throw new Error(
        `The dashboard couldn’t publish the run (HTTP ${response.status}). Check the project address and publishing workflow.`
      )
    }

    return response
  }

  const objects: ObjectStore = {
    name: "Refracto dashboard",
    conditionalCreate: true,
    has: async (key) => Boolean(await send("HEAD", key)),
    async read(key, length) {
      const found = await send("GET", key, length === undefined ? {} : { length: String(length) })

      return found && { bytes: await found.bytes(), version: found.headers.get("etag") ?? "" }
    },
    async write(key, bytes, options) {
      const response = await send("PUT", key, { options: JSON.stringify(options) }, bytes)

      return response?.status === 201
    },
    async list(prefix, limit, after) {
      const found: ObjectVersion[] = []
      let cursor = after

      while (found.length < limit) {
        const size = Math.min(1000, limit - found.length)
        const response = await send("POST", prefix, { limit: String(size), ...(cursor && { after: cursor }) })

        if (!response) {
          throw new Error("The dashboard couldn’t list the files.")
        }

        const page: ObjectVersion[] = await response.json()
        found.push(...page)

        if (page.length < size) {
          break
        }

        cursor = page.at(-1)?.key
      }

      return found
    }
  }

  return (config: ResolvedConfig): ResolvedConfig => ({
    ...config,
    blobs: imagesIn(objects),
    // Keep the checked-out baselines, but always publish through the dashboard.
    records: { ...omit(config.records, ["publishReview"]), ...runsIn(objects) },
    storybooks: storybookUpload(
      objects,
      contentTypeOf,
      { takesForks: process.env.FORK_STORYBOOKS === "true" },
      async (number) => {
        const response = await send("POST", "preview", { number: String(number) })

        if (response?.status === 202) {
          return "superseded"
        }
      }
    )
  })
}
