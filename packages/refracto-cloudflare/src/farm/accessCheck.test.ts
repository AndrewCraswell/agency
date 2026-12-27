import type { Repository } from "@better-apps/refracto/contracts/repository"
import { expect, it } from "vite-plus/test"
import { createAccessCheck } from "./accessCheck.ts"

const FARM = "https://farm.example.com"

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

const mayEnter = createAccessCheck({ audience: FARM, key: "secret", host, repositories: ["ada/shop"] })

it("lets in the farm's key and nothing close to it", async () => {
  expect(await mayEnter("Bearer secret")).toBe(true)
  expect(await mayEnter("Bearer secre")).toBe(false)
  expect(await mayEnter("secret")).toBe(false)
  expect(await mayEnter(null)).toBe(false)
})

it("lets in a run of its repositories, and no other one", async () => {
  expect(await mayEnter(`Bearer ada/shop for ${FARM}`)).toBe(true)
  expect(await mayEnter(`Bearer eve/shop for ${FARM}`)).toBe(false)
  expect(await mayEnter("Bearer ada/shop for https://other.example.com")).toBe(false)
})

it("lets in nobody without a key and repositories", async () => {
  const isOpen = createAccessCheck({ audience: FARM, key: undefined, host, repositories: [] })

  expect(await isOpen("Bearer undefined")).toBe(false)
  expect(await isOpen(`Bearer ada/shop for ${FARM}`)).toBe(false)
})
