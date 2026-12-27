import type { Repository } from "@better-apps/refracto/contracts/repository"
import { expect, it } from "vite-plus/test"
import { createAccessCheck, readProjects } from "./accessCheck.ts"

const FARM = "https://farm.example.com"
const SHOP = { organization: "contoso", project: "shop" }
const RIVAL = { organization: "fabrikam", project: "rival" }
const LOCAL = { organization: "contoso", project: "local" }

/** A host that signs notes such as `ada/shop for https://farm.example.com`. */
const host = {
  async checkProof(proof: string, audience: string): Promise<Repository | null> {
    const [path = "", signedFor] = proof.split(" for ")

    if (!signedFor) {
      throw new Error("This is no proof.")
    }

    return signedFor === audience ? { host: "github.com", id: "74", path } : null
  }
}

const mayEnter = createAccessCheck({
  audience: FARM,
  key: "secret",
  host,
  projects: [
    { ...SHOP, repository: "ada/shop" },
    { ...RIVAL, repository: "eve/rival" },
    { ...LOCAL, repository: null }
  ]
})

it("lets in the farm's key and nothing close to it", async () => {
  expect(await mayEnter("Bearer secret", SHOP)).toBe(true)
  expect(await mayEnter("Bearer secre", SHOP)).toBe(false)
  expect(await mayEnter("secret", SHOP)).toBe(false)
  expect(await mayEnter(null, SHOP)).toBe(false)
})

it("lets in a run of the project's repository, and no other one", async () => {
  expect(await mayEnter(`Bearer ada/shop for ${FARM}`, SHOP)).toBe(true)
  expect(await mayEnter(`Bearer eve/shop for ${FARM}`, SHOP)).toBe(false)
  expect(await mayEnter("Bearer ada/shop for https://other.example.com", SHOP)).toBe(false)
})

it("lets a run use the farm only for the project of its own repository", async () => {
  const rival = `Bearer eve/rival for ${FARM}`

  expect(await mayEnter(rival, RIVAL)).toBe(true)
  expect(await mayEnter(rival, SHOP)).toBe(false)
  // Both parts have to match, and a project without a repository is only for the key.
  expect(await mayEnter(rival, { ...RIVAL, organization: "contoso" })).toBe(false)
  expect(await mayEnter(rival, LOCAL)).toBe(false)
  expect(await mayEnter("Bearer secret", LOCAL)).toBe(true)
  expect(await mayEnter("Bearer secret", { ...SHOP, project: "unknown" })).toBe(false)
})

it("lets in nobody without a key and repositories", async () => {
  const isOpen = createAccessCheck({ audience: FARM, key: undefined, host, projects: [{ ...SHOP, repository: null }] })

  expect(await isOpen("Bearer undefined", SHOP)).toBe(false)
  expect(await isOpen(`Bearer ada/shop for ${FARM}`, SHOP)).toBe(false)
})

it("reads the list of projects from the settings", () => {
  expect(readProjects("contoso/shop=ada/shop, contoso/local")).toEqual([
    { ...SHOP, repository: "ada/shop" },
    { ...LOCAL, repository: null }
  ])
})

it.each(["", "ada/shop=contoso/shop/blog", "Contoso/shop=ada/shop", "contoso/shop=ada/shop,", "contoso=ada/shop"])(
  "doesn't guess what the list %j means",
  (text) => {
    expect(readProjects(text)).toBeNull()
  }
)
