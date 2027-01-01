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
  nbf?: number
  repository?: string
  repository_id?: string
  event_name?: string
  ref?: string
  workflow_ref?: string
  job_workflow_ref?: string
}

const shop = { host: "github.com", id: "74", path: "ada/shop" }
const askGitHub = vi.fn<() => Promise<Response>>()
let sign: (claims?: Claims, key?: CryptoKey, signer?: string) => Promise<string>
let checkGithubProof: typeof import("./proof.ts").checkGithubProof

const inOneHour = () => Math.floor(Date.now() / 1000) + 3600

const encode = (value: Claims | { alg: string; kid: string }) =>
  Buffer.from(JSON.stringify(value)).toString("base64url")

beforeEach(async () => {
  // The check remembers GitHub's keys, so each test gets a new one.
  vi.resetModules()
  checkGithubProof = (await import("./proof.ts")).checkGithubProof

  const kid = "github"
  const pair = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])
  const publicKey = await crypto.subtle.exportKey("jwk", pair.publicKey)
  askGitHub.mockClear()
  askGitHub.mockImplementation(async () => Response.json({ keys: [{ ...publicKey, kid }] }))
  vi.stubGlobal("fetch", askGitHub)

  sign = async (claims = {}, key = pair.privateKey, signer = kid) => {
    const text = [
      encode({ alg: "RS256", kid: signer }),
      encode({
        iss: "https://token.actions.githubusercontent.com",
        aud: FARM,
        exp: Math.floor(Date.now() / 1000) + 300,
        repository: "ada/shop",
        repository_id: "74",
        ...claims
      })
    ].join(".")

    const signature = await crypto.subtle.sign(ALGORITHM, key, Buffer.from(text))

    return `${text}.${Buffer.from(signature).toString("base64url")}`
  }
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("says which repository a workflow belongs to", async () => {
  expect(await checkGithubProof(await sign(), FARM)).toEqual(shop)
})

it.each([
  ["for another service", { aud: "https://other.example.com" }],
  ["from another signer", { iss: "https://eve.example.com" }],
  ["from yesterday", { exp: 1 }],
  ["for later", { nbf: inOneHour() }]
])("doesn't accept a proof %s", async (_name, claims) => {
  expect(await checkGithubProof(await sign(claims), FARM)).toBeNull()
})

it("doesn't accept what GitHub didn't sign", async () => {
  const other = await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])
  const [head, , signature] = (await sign()).split(".")
  const changed = encode({ iss: "https://token.actions.githubusercontent.com", aud: FARM, exp: inOneHour() })

  expect(await checkGithubProof(await sign({}, other.privateKey), FARM)).toBeNull()
  expect(await checkGithubProof([head, changed, signature].join("."), FARM)).toBeNull()
  await expect(checkGithubProof("no proof at all", FARM)).rejects.toThrow("JSON")
})

it("asks GitHub for its keys at most once a minute, however many made-up keys come in", async () => {
  vi.useFakeTimers({ toFake: ["Date"] })

  for (const signer of ["made-up-1", "made-up-2", "made-up-3"]) {
    expect(await checkGithubProof(await sign({}, undefined, signer), FARM)).toBeNull()
  }

  expect(await checkGithubProof(await sign(), FARM)).toEqual(shop)
  expect(askGitHub).toHaveBeenCalledTimes(1)

  vi.advanceTimersByTime(61_000)
  await checkGithubProof(await sign({}, undefined, "made-up-4"), FARM)

  expect(askGitHub).toHaveBeenCalledTimes(2)
})

it("asks again at once when GitHub didn't answer", async () => {
  askGitHub.mockRejectedValueOnce(new Error("GitHub is down."))

  await expect(checkGithubProof(await sign(), FARM)).rejects.toThrow("GitHub is down.")
  expect(await checkGithubProof(await sign(), FARM)).toEqual(shop)
})

it("reserves publishing for the repository's workflow_run job and approved reusable workflow", async () => {
  const ref = "refs/heads/main"

  const publisher = {
    event_name: "workflow_run",
    ref,
    workflow_ref: "ada/shop/.github/workflows/refracto-publish.yml@" + ref,
    job_workflow_ref: "ada/shop/.github/workflows/refracto-dashboard.yml@" + ref
  }

  const verify = async (changes: Claims) => checkGithubProof(await sign({ ...publisher, ...changes }), FARM, "publish")
  expect(await verify({})).toEqual(shop)
  expect(
    await verify({ job_workflow_ref: "betterapps-hq/refracto-action/.github/workflows/dashboard.yml@refs/tags/v0" })
  ).toEqual(shop)
  expect(await verify({ event_name: "pull_request" })).toBeNull()
  expect(await verify({ workflow_ref: "ada/shop/.github/workflows/other.yml@" + ref })).toBeNull()
  expect(await verify({ job_workflow_ref: "eve/action/.github/workflows/dashboard.yml@" + ref })).toBeNull()
  expect(await verify({ aud: "https://other.example.com" })).toBeNull()
})
