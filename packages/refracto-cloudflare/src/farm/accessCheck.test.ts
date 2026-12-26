import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"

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

const askGitHub = vi.fn<() => Promise<Response>>()
let sign: (claims?: Claims, key?: CryptoKey, signer?: string) => Promise<string>
let createAccessCheck: typeof import("./accessCheck.ts").createAccessCheck
let mayEnter: ReturnType<typeof createAccessCheck>

const encode = (value: Claims | { alg: string; kid: string }) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

beforeEach(async () => {
  // The check remembers GitHub's keys, so each test gets a new one.
  vi.resetModules()
  createAccessCheck = (await import("./accessCheck.ts")).createAccessCheck
  mayEnter = createAccessCheck({ audience: FARM, key: "secret", repositories: ["ada/shop"] })

  const kid = "github"
  const pair = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])
  const publicKey = await crypto.subtle.exportKey("jwk", pair.publicKey)
  askGitHub.mockClear()
  askGitHub.mockImplementation(async () => Response.json({ keys: [{ ...publicKey, kid }] }))
  vi.stubGlobal("fetch", askGitHub)

  sign = async (claims = {}, key = pair.privateKey, signer = kid) => {
    const now = Math.floor(Date.now() / 1000)

    const text = [
      encode({ alg: "RS256", kid: signer }),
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

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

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

it("asks GitHub for its keys at most once a minute, however many made-up keys come in", async () => {
  vi.useFakeTimers({ toFake: ["Date"] })

  for (const signer of ["made-up-1", "made-up-2", "made-up-3"]) {
    expect(await mayEnter(await sign({}, undefined, signer))).toBe(false)
  }

  expect(await mayEnter(await sign())).toBe(true)
  expect(askGitHub).toHaveBeenCalledTimes(1)

  vi.advanceTimersByTime(61_000)
  await mayEnter(await sign({}, undefined, "made-up-4"))

  expect(askGitHub).toHaveBeenCalledTimes(2)
})

it("asks again at once when GitHub didn't answer", async () => {
  askGitHub.mockRejectedValueOnce(new Error("GitHub is down."))

  expect(await mayEnter(await sign())).toBe(false)
  expect(await mayEnter(await sign())).toBe(true)
})
