import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import {
  DEMO_CODE,
  DEMO_TERMINAL,
  DEMO_TERMINAL_CODE,
  demoSignIn,
  refuse,
  refuseTerminal
} from "../../../../demo/demoSignIn.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()
const LINK = `/terminal#${DEMO_TERMINAL_CODE}`

/** Knows whether someone is signed in, and keeps what the page answered to the terminal. */
function createServer({ isSignedIn = true } = {}) {
  const server = { isSignedIn, answers: Array.of<{ code: string; isApproved: boolean }>() }

  const signIn = async (request: Request) => {
    const { pathname } = new URL(request.url)

    if (pathname === "/auth/account" && !server.isSignedIn) {
      return refuse(401, "You’re signed out.")
    }

    if (pathname === "/auth/terminal/answer") {
      server.answers.push(await request.clone().json())
    }

    if (pathname === "/auth/session" || pathname === "/auth/github") {
      server.isSignedIn = true
    } else if (pathname === "/auth/sign-out") {
      server.isSignedIn = false
    }

    return demoSignIn(request)
  }

  return { server, signIn }
}

const heading = (page: Page, name: string) => page.getByRole("heading", { name })
const askToSignIn = (page: Page) => heading(page, "Sign in to your terminal?").waitFor()

describe("signing in from a terminal", () => {
  it("only says yes after a click", async () => {
    const { server, signIn } = createServer()
    const { page } = await openApp(LINK, { signIn })
    await askToSignIn(page)
    await page.getByText(DEMO_TERMINAL_CODE).waitFor()

    expect(server.answers).toEqual([])

    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await heading(page, "You’re signed in").waitFor()

    expect(server.answers).toEqual([{ code: "WDJBMJHT", isApproved: true }])
  })

  it("says no", async () => {
    const { server, signIn } = createServer()
    const { page } = await openApp(LINK, { signIn })
    await page.getByRole("button", { name: "Cancel" }).click()
    await heading(page, "Your terminal isn’t signed in").waitFor()

    expect(server.answers).toEqual([{ code: "WDJBMJHT", isApproved: false }])
  })

  it("keeps the code for someone who signs in with GitHub first", async () => {
    const { server, signIn } = createServer({ isSignedIn: false })
    const { page } = await openApp(LINK, { signIn })
    await page.getByRole("link", { name: "Sign in with GitHub" }).click()
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await heading(page, "You’re signed in").waitFor()

    expect(server.answers).toEqual([{ code: "WDJBMJHT", isApproved: true }])
  })

  it("keeps the code for someone who signs in with email first", async () => {
    const { signIn } = createServer({ isSignedIn: false })
    const { page } = await openApp(LINK, { signIn })
    await page.getByRole("button", { name: "Sign in with email" }).click()
    await page.getByLabel("Email address").fill("alex@contoso.com")
    await page.keyboard.press("Enter")
    await heading(page, "Check your email").waitFor()
    await page.keyboard.type(DEMO_CODE)

    await expect.poll(isShown(page.getByRole("button", { name: "Sign in", exact: true }))).toBe(true)
    expect(pathOf(page)()).toBe("/terminal")
  })

  it("keeps the code for someone who uses another account", async () => {
    const { signIn } = createServer()
    const { page } = await openApp(LINK, { signIn })
    await page.getByRole("button", { name: "Use another account" }).click()

    await expect.poll(isShown(page.getByRole("link", { name: "Sign in with GitHub" }))).toBe(true)
    await page.getByText(DEMO_TERMINAL_CODE).waitFor()
  })

  it("leads back here when GitHub didn’t sign someone in", async () => {
    const { signIn } = createServer({ isSignedIn: false })
    const { page, goTo } = await openApp(LINK, { signIn })
    await askToSignIn(page)
    await goTo("/sign-in?problem=interrupted&page=/terminal")
    await page.getByText("You’re not signed in yet. Try again.").waitFor()
    await page.getByText(DEMO_TERMINAL_CODE).waitFor()

    expect(pathOf(page)()).toBe("/terminal")
  })

  it("leads back here with the reason when someone has no account", async () => {
    const { signIn } = createServer({ isSignedIn: false })
    const { page, goTo } = await openApp(LINK, { signIn })
    await askToSignIn(page)
    await goTo("/sign-in?problem=no-account&page=/terminal")
    await page.getByText("There’s no account for this email address.").waitFor()

    await expect.poll(isShown(page.getByText(DEMO_TERMINAL_CODE))).toBe(true)
  })

  it("forgets the code after the answer", async () => {
    const { signIn } = createServer()
    const { page, goTo } = await openApp(LINK, { signIn })
    await page.getByRole("button", { name: "Cancel" }).click()
    await heading(page, "Your terminal isn’t signed in").waitFor()
    await goTo("/terminal")

    await expect.poll(isShown(heading(page, "Enter the code from your terminal"))).toBe(true)
  })

  it("takes a code that someone types, and a second one after a wrong one", async () => {
    const { signIn } = createServer()
    const { page } = await openApp("/terminal", { signIn })
    await page.getByLabel("Letter 1 of 8").fill("wdjb-mjhl")
    await page.getByText("This code isn’t right.").waitFor()
    await page.getByLabel("Letter 1 of 8").fill("wdjb-mjht")

    await expect.poll(isShown(heading(page, "Sign in to your terminal?"))).toBe(true)
  })

  it("says so when the code runs out in front of someone", async () => {
    const { page } = await openApp(LINK, {
      signIn: async (request) =>
        new URL(request.url).pathname === "/auth/terminal/code"
          ? Response.json({ computer: "ALEX-LAPTOP", system: "windows", secondsLeft: 2, connects: null })
          : demoSignIn(request)
    })

    await askToSignIn(page)

    await expect.poll(isShown(heading(page, "This code has expired")), { timeout: 10_000 }).toBe(true)
  })

  it("says so when the terminal stopped before the answer", async () => {
    const { page } = await openApp(LINK, {
      signIn: async (request) =>
        new URL(request.url).pathname === "/auth/terminal/answer" ? refuseTerminal(410, "stopped") : demoSignIn(request)
    })

    await page.getByRole("button", { name: "Sign in", exact: true }).click()

    await expect.poll(isShown(heading(page, "Your terminal stopped waiting"))).toBe(true)
  })
})

/** Stands in for the server, GitHub, and the terminal. `states` says how far the terminal is, one after the other. */
function createConnection(states: readonly object[] = []) {
  const left = [...states]
  const requests = Array.of<string>()

  const signIn = async (request: Request) => {
    const { pathname } = new URL(request.url)
    requests.push(pathname)

    switch (pathname) {
      case "/auth/terminal/code":
        return Response.json({ ...DEMO_TERMINAL, connects: "github.com" })
      case "/auth/terminal/connection/state":
        return Response.json({ account: null, problem: null, ...(left.length > 1 ? left.shift() : left[0]) })
      default:
        return demoSignIn(request)
    }
  }

  return { signIn, requests }
}

const CONNECT_LINK = `/terminal?connect=github.com#${DEMO_TERMINAL_CODE}`
const askToConnect = (page: Page) => heading(page, "Connect GitHub to your terminal?").waitFor()

describe("connecting GitHub from a terminal", () => {
  it("leaves for GitHub only after a click, and waits for the terminal afterwards", async () => {
    const { signIn, requests } = createConnection([
      { state: "connecting" },
      { state: "connecting" },
      { state: "connected", account: "alexkim" }
    ])

    const { page, goTo } = await openApp(CONNECT_LINK, { signIn })
    await askToConnect(page)
    expect(requests).not.toContain("/auth/terminal/connection/leave")

    await page.getByRole("button", { name: "Connect GitHub" }).click()
    await heading(page, "GitHub is connected").waitFor()
    await page.getByText("You can approve there as alexkim.").waitFor()

    // The code is used up.
    await goTo("/terminal")
    await expect.poll(isShown(heading(page, "Enter the code from your terminal"))).toBe(true)
  })

  it("asks again with the same code after GitHub said no", async () => {
    const { signIn } = createConnection([{ state: "connected", account: "alexkim" }])
    const { page, goTo } = await openApp(CONNECT_LINK, { signIn })
    await askToConnect(page)
    await goTo("/terminal?connection=declined")
    await page.getByText("GitHub didn’t connect. Try again.").waitFor()
    await page.getByRole("button", { name: "Connect GitHub" }).click()

    await expect.poll(isShown(heading(page, "GitHub is connected"))).toBe(true)
  })

  it("asks again when the terminal got nothing for GitHub’s code", async () => {
    const { signIn } = createConnection([{ state: "waiting", problem: "interrupted" }])
    const { page } = await openApp(`/terminal?connection=connecting#${DEMO_TERMINAL_CODE}`, { signIn })
    await askToConnect(page)

    await expect.poll(isShown(page.getByText("GitHub didn’t connect. Try again."))).toBe(true)
  })

  it("lets people try again when GitHub isn’t answering", async () => {
    const { signIn } = createConnection([{ state: "waiting", problem: "unavailable" }])
    const { page } = await openApp(`/terminal?connection=connecting#${DEMO_TERMINAL_CODE}`, { signIn })
    await heading(page, "GitHub isn’t answering").waitFor()
    await page.getByRole("button", { name: "Try again" }).click()

    await expect.poll(isShown(heading(page, "Connect GitHub to your terminal?"))).toBe(true)
  })

  it("leads to the right command after the code has ended", async () => {
    const { page } = await openApp(CONNECT_LINK, {
      signIn: async (request) =>
        new URL(request.url).pathname === "/auth/terminal/code" ? refuseTerminal(404, "wrongCode") : demoSignIn(request)
    })

    await heading(page, "This code has expired").waitFor()

    await expect.poll(isShown(page.getByText("refracto connect"))).toBe(true)
  })
})
