import { afterEach, expect, it, vi } from "vite-plus/test"
import { farmAt } from "../farm/farmAt.ts"
import { captureFarm } from "./captureFarm.ts"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it("runs on GitHub even if local settings name a farm", async () => {
  const configured = farmAt({ address: "https://farm.example", organization: "team", project: "shop" })
  expect(await captureFarm("github", configured, process.cwd())).toBeUndefined()
  expect(await captureFarm("refracto", configured, process.cwd())).toBe(configured)
  await expect(captureFarm("other", configured, process.cwd())).rejects.toThrow("capture-on")
})

it.each([
  ["refracto", "https://farm.example"],
  ["https://own.example", "https://own.example"]
])("selects %s for the dashboard project", async (choice, address) => {
  vi.stubEnv("GITHUB_ACTIONS", "true")
  vi.stubEnv("GITHUB_WORKSPACE", process.cwd())
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_URL", "https://token.example/")
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "request")
  vi.stubEnv("REFRACTO_DASHBOARD", "https://dashboard.example/projects/shop")
  const audiences: (string | null)[] = []
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    if (url.origin === "https://token.example") {
      audiences.push(url.searchParams.get("audience"))

      return Response.json({ value: "proof" })
    }

    expect(url.pathname).toBe("/projects/shop/api/capture")
    expect(url.searchParams.get("folder")).toBe("apps/shop")
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer proof")

    return Response.json({ organization: "team", project: "shop", address: "https://farm.example" })
  })
  expect((await captureFarm(choice, undefined, "apps/shop"))?.name).toBe(address)
  expect(audiences).toEqual(["https://dashboard.example/projects/shop"])
})
