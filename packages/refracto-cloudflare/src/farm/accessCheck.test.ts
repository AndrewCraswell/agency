import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { createAccessCheck } from "./accessCheck.ts"

const FARM = "https://farm.example.com"

const ALGORITHM = {
  name: "RSASSA-PKCS1-v1_5",
  hash: "SHA-256",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1])
}

interface Claims {
  iss?: string
  aud?: string
  exp?: number
  repository?: string
}

let keyNumber = 0
let sign: (claims?: Claims, key?: CryptoKey) => Promise<string>

const encode = (value: Claims | { alg: string; kid: string }) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

beforeEach(async () => {
  // Each test has a key of its own, because the check remembers the ones that it has seen.
  const kid = `key-${(keyNumber += 1)}`
  const pair = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])
  const publicKey = await crypto.subtle.exportKey("jwk", pair.publicKey)
  vi.stubGlobal("fetch", async () => Response.json({ keys: [{ ...publicKey, kid }] }))

  sign = async (claims = {}, key = pair.privateKey) => {
    const now = Math.floor(Date.now() / 1000)

    const text = [
      encode({ alg: "RS256", kid }),
      encode({
        iss: "https://token.actions.githubusercontent.com",
        aud: FARM,
        exp: now + 300,
        repository: "ada/shop",
        ...claims
      })
    ].join(".")

    const signature = await crypto.subtle.sign(ALGORITHM, key, Buffer.from(text))

    return `Bearer ${text}.${Buffer.from(signature).toString("base64url")}`
  }
})

afterEach(() => void vi.unstubAllGlobals())

const mayEnter = createAccessCheck({ audience: FARM, key: "secret", repositories: ["ada/shop"] })

it("lets in the farm's key and nothing close to it", async () => {
  expect(await mayEnter("Bearer secret")).toBe(true)
  expect(await mayEnter("Bearer secre")).toBe(false)
  expect(await mayEnter("secret")).toBe(false)
  expect(await mayEnter(null)).toBe(false)
  expect(await createAccessCheck({ audience: FARM, key: undefined, repositories: [] })("Bearer undefined")).toBe(false)
})

it("lets in a workflow of its repository", async () => {
  expect(await mayEnter(await sign())).toBe(true)
})

it.each([
  ["another repository", { repository: "eve/shop" }],
  ["another service", { aud: "https://other.example.com" }],
  ["another signer", { iss: "https://eve.example.com" }],
  ["a token from yesterday", { exp: 1 }]
])("keeps out %s", async (_name, claims) => {
  expect(await mayEnter(await sign(claims))).toBe(false)
})

it("keeps out a token that GitHub didn't sign", async () => {
  const other = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])

  expect(await mayEnter(await sign({}, other.privateKey))).toBe(false)
})
