import { readFile } from "node:fs/promises"
import { describe, expect, it, vi } from "vite-plus/test"
import { createKeyStore, openDashboard, prepareComputer } from "../fixtures/dashboard.ts"
import type { openExternally } from "../openExternally.ts"
import { connect } from "./connect.ts"
import { login } from "./login.ts"
import { logout } from "./logout.ts"
import { readSignIn, saveConnections, saveSignIn } from "./savedSignIn.ts"
import { whoami } from "./whoami.ts"

/** Someone who is signed in, and says yes as soon as the page is open. */
async function prepare({ isMissing = false } = {}) {
  const [dashboard, computer] = [await openDashboard(), await prepareComputer()]
  const store = createKeyStore({ isMissing })

  const openBrowser = vi.fn<typeof openExternally>(() => {
    dashboard.state = "approved"
  })

  const parts = { keys: store.keys, openBrowser, exit: vi.fn<(code: number) => void>() }
  await login({ address: dashboard.address }, parts)
  dashboard.state = "waiting"
  openBrowser.mockClear()
  computer.clearOutput()

  return {
    dashboard,
    openBrowser,
    ...computer,
    ...store,
    connect: (flags = {}) => connect(flags, parts),
    whoami: (flags = {}) => whoami(flags, store),
    readConnections: async () => (await readSignIn(store.keys))?.connections
  }
}

describe("connect", () => {
  it("opens the page with the code, waits for the yes, and says as whom", async () => {
    const test = await prepare()
    await test.connect()

    expect(test.openBrowser).toHaveBeenCalledExactlyOnceWith(
      `${test.dashboard.address}/terminal?connect=github.com#WDJB-MJHT`,
      expect.any(Function)
    )
    expect(test.readOutput()).toContain("Only continue there if it shows this code: WDJB-MJHT")
    expect(test.readOutput()).toContain("GitHub is connected as alexkim")
    expect(await test.readConnections()).toEqual({ "github.com": "sealed-1" })
  })

  it("prints one JSON document without the connection", async () => {
    const test = await prepare()
    await test.connect({ json: true })
    const output = test.readOutput()

    expect(JSON.parse(output.slice(output.indexOf("{")))).toEqual({
      host: "github.com",
      service: "GitHub",
      account: "alexkim"
    })
    expect(output).not.toContain("sealed-1")
    expect(await readFile(test.file, "utf8")).not.toContain("sealed-1")
  })

  it("asks to sign in first, also after someone took the token back", async () => {
    const test = await prepare()
    test.dashboard.tokens.clear()
    await expect(test.connect()).rejects.toMatchObject({ code: "signInNeeded", next: "refracto login" })

    await logout({}, test)
    await expect(test.connect()).rejects.toThrow("Sign in first. Then you can connect GitHub.")
    expect(test.openBrowser).not.toHaveBeenCalled()
  })

  it.each([
    ["declined", "connectionCanceled"],
    ["expired", "codeExpired"]
  ] as const)("ends when the page says %s, and stays signed in", async (state, code) => {
    const test = await prepare()
    test.dashboard.state = state

    await expect(test.connect({ browser: false })).rejects.toMatchObject({ code, next: "refracto connect" })
    expect(await readSignIn(test.keys)).toMatchObject({ token: "refracto_1" })
  })

  it("goes with every question to the dashboard, and ends with the sign-in", async () => {
    const test = await prepare()
    await test.connect()
    test.clearOutput()
    await test.whoami()
    expect(test.readOutput()).toContain("alexkim at github.com")

    await logout({}, test)
    await expect(test.whoami()).rejects.toMatchObject({ code: "signInNeeded" })
    expect(test.saved.size).toBe(0)
  })
})

describe("connect --off", () => {
  it("takes the permission back and forgets the connection", async () => {
    const test = await prepare()
    await test.connect()
    await test.connect({ off: true })

    expect(test.readOutput()).toContain("GitHub is disconnected")
    expect(test.dashboard.requests).toContain("DELETE /auth/connections/github.com")
    expect(await test.readConnections()).toEqual({})
  })

  it("says so when nothing was connected", async () => {
    const test = await prepare()
    await test.connect({ off: true, json: true })
    const output = test.readOutput()

    expect(output).toContain("GitHub wasn't connected")
    expect(JSON.parse(output.slice(output.indexOf("{")))).toEqual({ host: "github.com", wasConnected: false })
    expect(test.dashboard.requests).not.toContain("DELETE /auth/connections/github.com")
  })
})

describe("a renewed connection", () => {
  it.each([false, true])("is saved at once, and used from then on (without a store: %s)", async (isMissing) => {
    const test = await prepare({ isMissing })
    await test.connect()
    test.dashboard.renewsConnection = true
    await test.whoami()
    expect(await test.readConnections()).toEqual({ "github.com": "sealed-2" })

    test.dashboard.renewsConnection = false
    await test.whoami()
    expect(test.dashboard.connections.at(-1)).toBe("github.com=sealed-2")
  })

  it("is saved by two commands at the same time, without locking either of them out", async () => {
    const test = await prepare()
    await test.connect()
    test.dashboard.renewsConnection = true
    await Promise.all([test.whoami(), test.whoami()])

    expect((await test.readConnections())?.["github.com"]).toMatch(/^sealed-[23]$/)
    expect(test.saved.size).toBe(1)
  })

  it("can be saved while many others read the file", async () => {
    const { keys } = createKeyStore()
    await prepareComputer()
    const signIn = { address: "https://app.refracto.dev", token: "refracto_1", endsAt: "2027-03-28T10:00:00.000Z" }
    await saveSignIn(signIn, keys)

    const seen = await Promise.all(
      Array.from({ length: 20 }, async (_, index) => {
        await saveConnections("refracto_1", { "github.com": `sealed-${index}` }, keys)

        return readSignIn(keys)
      })
    )

    expect(seen.map((each) => each?.token)).toEqual(Array.from({ length: 20 }, () => "refracto_1"))
  })

  it("never brings back a sign-in that someone has ended or replaced", async () => {
    const test = await prepare()
    await saveConnections("refracto_other", { "github.com": "sealed" }, test.keys)
    expect(await test.readConnections()).toBeUndefined()

    await logout({}, test)
    await saveConnections("refracto_1", { "github.com": "sealed" }, test.keys)
    expect(await readSignIn(test.keys)).toBeNull()
  })
})
