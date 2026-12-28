import { stat } from "node:fs/promises"
import { describe, expect, it, vi } from "vite-plus/test"
import { createKeyStore, openDashboard, prepareComputer } from "../fixtures/dashboard.ts"
import type { openExternally } from "../openExternally.ts"
import { login } from "./login.ts"
import { logout } from "./logout.ts"
import { readSignIn } from "./savedSignIn.ts"
import { whoami } from "./whoami.ts"

async function prepare({ isMissing = false } = {}) {
  const [dashboard, computer] = [await openDashboard(), await prepareComputer()]
  const store = createKeyStore({ isMissing })

  // The person says yes as soon as the page is open.
  const openBrowser = vi.fn<typeof openExternally>(() => {
    dashboard.state = "approved"
  })

  const exit = vi.fn<(code: number) => void>()

  return {
    dashboard,
    openBrowser,
    exit,
    ...computer,
    ...store,
    login: (flags = {}) => login({ address: dashboard.address, ...flags }, { keys: store.keys, openBrowser, exit }),
    logout: (flags = {}) => logout(flags, store),
    whoami: (flags = {}) => whoami(flags, store)
  }
}

describe("login", () => {
  it("opens the page with the code, waits for the yes, and greets the person", async () => {
    const test = await prepare()
    await test.login()

    expect(test.openBrowser).toHaveBeenCalledExactlyOnceWith(
      `${test.dashboard.address}/terminal#WDJB-MJHT`,
      expect.any(Function)
    )
    expect(test.readOutput()).toContain("Only continue there if it shows this code: WDJB-MJHT")
    expect(test.readOutput()).toContain("Welcome, Alex")
    expect(await readSignIn(test.keys)).toMatchObject({ address: test.dashboard.address, token: "refracto_1" })
  })

  it("prints one JSON document without the token", async () => {
    const test = await prepare()
    await test.login({ json: true })
    const output = test.readOutput()

    expect(JSON.parse(output.slice(output.indexOf("{")))).toEqual({
      address: test.dashboard.address,
      id: "alex",
      name: "Alex Kim",
      email: "alex@contoso.com",
      endsAt: "2027-03-28T10:00:00.000Z",
      keptIn: "system"
    })
    expect(output).not.toContain("refracto_1")
  })

  it("only shows the address when no browser should open", async () => {
    const test = await prepare()
    setTimeout(() => (test.dashboard.state = "approved"), 50)
    await test.login({ browser: false })

    expect(test.openBrowser).not.toHaveBeenCalled()
    expect(test.readOutput()).toContain("Welcome, Alex")
  })

  it("says where the sign-in is when the system has no store", async () => {
    const test = await prepare({ isMissing: true })
    await test.login()

    expect(test.readOutput()).toContain("Your sign-in is in a file that only you can read:")
    expect(test.readOutput()).toContain(test.file)
  })

  it.each([
    ["declined", "signInCanceled"],
    ["expired", "codeExpired"],
    ["stopped", "codeExpired"]
  ] as const)("ends when the page says %s", async (state, code) => {
    const test = await prepare()
    test.dashboard.state = state

    await expect(test.login({ browser: false })).rejects.toMatchObject({ code, next: "refracto login" })
    expect(await readSignIn(test.keys)).toBeNull()
  })

  it("stops waiting when the time is over", async () => {
    const test = await prepare()
    test.dashboard.secondsLeft = 0.1

    await expect(test.login({ browser: false })).rejects.toMatchObject({ code: "codeExpired" })
  })

  it("goes on when the network was away for a moment", async () => {
    const test = await prepare()

    test.openBrowser.mockImplementation(() => {
      test.dashboard.isDown = true

      setTimeout(() => {
        test.dashboard.isDown = false
        test.dashboard.state = "approved"
      }, 50)
    })

    await test.login()

    expect(test.readOutput()).toContain("Welcome, Alex")
  })

  it("says so when nobody answers, or when it isn't Refracto", async () => {
    const test = await prepare()
    test.dashboard.isDown = true
    await expect(test.login()).rejects.toMatchObject({ code: "dashboardNotAnswering", next: "refracto status" })

    test.dashboard.isDown = false
    test.dashboard.linkTo = "https://example.com"
    await expect(test.login()).rejects.toThrow("wants to open another website")
    expect(test.openBrowser).not.toHaveBeenCalled()
  })

  it("tells the page when someone stops it with Ctrl+C", async () => {
    const test = await prepare()
    const waiting = test.login({ browser: false })
    await vi.waitFor(() => expect(test.dashboard.requests).toContain("POST /auth/terminal/token"))
    process.emit("SIGINT")

    await expect(waiting).rejects.toThrow("The code has expired.")
    await vi.waitFor(() => expect(test.exit).toHaveBeenCalledWith(130))
    expect(test.dashboard.requests).toContain("POST /auth/terminal/stop")
  })

  it("takes back the token that it replaces", async () => {
    const test = await prepare()
    await test.login()
    await test.login()

    expect([...test.dashboard.tokens]).toEqual(["refracto_2"])
  })
})

describe("whoami", () => {
  it("shows the person and the dashboard", async () => {
    const test = await prepare()
    await test.login()
    test.clearOutput()
    await test.whoami()

    expect(test.readOutput()).toContain("Alex Kim")
    expect(test.readOutput()).toContain("alex@contoso.com")
    expect(test.readOutput()).toContain(new URL(test.dashboard.address).host)
  })

  it("asks to sign in, also after someone took the token back", async () => {
    const test = await prepare()
    await expect(test.whoami()).rejects.toMatchObject({ code: "signInNeeded", next: "refracto login" })

    await test.login()
    test.dashboard.tokens.clear()
    await expect(test.whoami()).rejects.toThrow("Your sign-in has ended.")
  })
})

describe("logout", () => {
  it("takes the token back and forgets it", async () => {
    const test = await prepare()
    await test.login()
    await test.logout()

    expect(test.readOutput()).toContain("You're signed out")
    expect(test.dashboard.tokens.size).toBe(0)
    expect(test.hasKey()).toBe(false)
    await expect(stat(test.file)).rejects.toThrow("ENOENT")
  })

  it("also works when nobody was signed in", async () => {
    const test = await prepare()
    await test.logout({ json: true })

    expect(test.readOutput()).toContain("You weren't signed in")
    expect(test.dashboard.requests).toEqual([])
  })

  it("forgets the token when the dashboard doesn't answer, and says so", async () => {
    const test = await prepare()
    await test.login()
    test.dashboard.isDown = true
    await test.logout()

    expect(test.readOutput()).toContain("The dashboard didn't answer")
    expect(await readSignIn(test.keys)).toBeNull()
  })

  it("signs out every terminal, and changes nothing when that fails", async () => {
    const test = await prepare()
    await expect(test.logout({ everywhere: true })).rejects.toMatchObject({ code: "signInNeeded" })

    await test.login()
    test.dashboard.tokens.add("refracto_other")
    test.dashboard.isDown = true
    await expect(test.logout({ everywhere: true })).rejects.toMatchObject({ code: "dashboardNotAnswering" })
    expect(await readSignIn(test.keys)).not.toBeNull()

    test.dashboard.isDown = false
    await test.logout({ everywhere: true })
    expect(test.dashboard.tokens.size).toBe(0)
    expect(test.readOutput()).toContain("Every terminal is signed out")
  })
})
