import path from "node:path"
import { z } from "zod"
import type { CaptureFarm } from "../contracts/captureFarm.ts"
import { farmAt } from "../farm/farmAt.ts"
import { proveRun } from "../farm/proveRun.ts"
import { isFarmAddress } from "../reviewAddress.ts"
import { dashboardEndpoint } from "./dashboardPublisher.ts"

const id = z.string().regex(/^[a-z0-9]{1,20}$/)
const target = z.object({ organization: id, project: id, address: z.string().refine(isFarmAddress).nullable() })

export async function captureFarm(choice: string, configured: CaptureFarm | undefined, projectDir: string) {
  if (choice === "github") {
    return undefined
  }

  if (choice !== "refracto" && !isFarmAddress(choice)) {
    throw new Error("Set capture-on to github, refracto or an HTTPS farm address.")
  }

  const dashboard = process.env.REFRACTO_DASHBOARD?.replace(/\/$/, "")

  if (!dashboard) {
    if (choice === "refracto" && configured) {
      return configured
    }

    throw new Error("Set dashboard to the project address to use a capture farm.")
  }

  const folder = path.relative(process.env.GITHUB_WORKSPACE ?? process.cwd(), projectDir).replaceAll("\\", "/")
  const endpoint = dashboardEndpoint(dashboard, folder, "capture")

  const response = await fetch(endpoint, {
    redirect: "error",
    headers: { authorization: "Bearer " + (await proveRun(dashboard)()) }
  })

  if (!response.ok) {
    throw new Error(`The dashboard couldn’t find the capture farm (HTTP ${response.status}).`)
  }

  const { address, organization, project } = target.parse(await response.json())
  const farm = choice === "refracto" ? address : choice

  if (!farm) {
    throw new Error("Configure the dashboard’s capture farm or choose github.")
  }

  return farmAt({ address: farm, organization, project })
}
