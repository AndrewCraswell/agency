import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { DEMO_CODE, demoSignIn, refuse } from "../../../../demo/demoSignIn.ts"
import { withoutSignIn, type SignInAnswers } from "../../../review/withoutSignIn.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()
const EMAIL = "alex@contoso.com"

/** Answers one address differently from the demo. */
const answering =
  (address: string, answer: () => Response): SignInAnswers =>
  async (request) =>
    new URL(request.url).pathname === address ? answer() : demoSignIn(request)

async function askForCode(page: Page) {
  await page.getByRole("button", { name: "Sign in with email" }).click()
  await page.getByLabel("Email address").fill(EMAIL)
  await page.keyboard.press("Enter")
  await page.getByRole("heading", { name: "Check your email" }).waitFor()
}

/** Remembers where the page leads to, instead of leaving for GitHub. */
function rememberAddresses() {
  const asked: URL[] = []

  const signIn: SignInAnswers = async (request) => {
    asked.push(new URL(request.url))

    return demoSignIn(request)
  }

  return { asked, signIn }
}

describe("the step after signing in with GitHub", () => {
  it("leads to GitHub, and then to the page that someone asked for", async () => {
    const { asked, signIn } = rememberAddresses()
    const { page } = await openApp("/sign-in?connect=github.com&page=/library", { signIn })
    await page.getByRole("link", { name: "Continue to GitHub" }).click()

    await expect.poll(pathOf(page)).toBe("/library")
    const { searchParams } = asked.find(({ pathname }) => pathname === "/auth/connections/github.com")!
    const next = new URL(searchParams.get("page")!, "https://refracto.example.com")

    expect(next.pathname).toBe("/auth/connections/github.com/offer")
    expect(new URL(next.searchParams.get("page")!).pathname).toBe("/library")
  })

  it("can be skipped", async () => {
    const { asked, signIn } = rememberAddresses()
    const { page } = await openApp("/sign-in?connect=github.com&page=/library", { signIn })
    await page.getByRole("link", { name: "Not now" }).click()

    await expect.poll(pathOf(page)).toBe("/library")
    expect(asked.some(({ pathname }) => pathname.startsWith("/auth/connections/"))).toBe(false)
  })

  it("says when GitHub didn’t connect", async () => {
    const { page } = await openApp("/sign-in?connect=github.com&connection=declined")

    await expect.poll(isShown(page.getByText("GitHub didn’t connect. Try again."))).toBe(true)
  })

  it("comes after confirming an address, for someone from GitHub", async () => {
    const { asked, signIn } = rememberAddresses()
    const { page } = await openApp("/sign-in?confirm=email&from=github&page=/library", { signIn })
    await page.getByRole("heading", { name: "Confirm your email" }).waitFor()
    await page.getByText(EMAIL).waitFor()
    await page.keyboard.type(DEMO_CODE)

    await expect.poll(pathOf(page)).toBe("/library")
    expect(asked.map(({ pathname }) => pathname)).toContain("/auth/connections/github.com/offer")
  })
})

describe("signing in", () => {
  it("leads to the page that someone asked for, with GitHub", async () => {
    const { page } = await openApp("/sign-in?page=/library")
    await page.getByRole("link", { name: "Sign in with GitHub" }).click()

    await expect.poll(pathOf(page)).toBe("/library")
  })

  it("offers only the ways that the dashboard has", async () => {
    const { page } = await openApp("/sign-in", {
      signIn: answering("/auth/ways", () => Response.json(["github"]))
    })

    await page.getByRole("link", { name: "Sign in with GitHub" }).waitFor()

    expect(await page.getByRole("link", { name: "Sign in with Google" }).count()).toBe(0)
    expect(await page.getByRole("button", { name: "Sign in with email" }).count()).toBe(0)
  })

  it("asks for the ways again after a problem", async () => {
    let answers = 0

    const { page } = await openApp("/sign-in", {
      signIn: answering("/auth/ways", () => {
        answers += 1

        return answers === 1 ? refuse(503, "Sign-in isn’t working right now.") : Response.json(["github"])
      })
    })

    await page.getByRole("heading", { name: "Sign-in isn’t working right now" }).waitFor()
    await page.getByRole("button", { name: "Try again" }).click()

    await expect.poll(isShown(page.getByRole("link", { name: "Sign in with GitHub" }))).toBe(true)
  })

  it("leads to the page that someone asked for, with a code", async () => {
    const { page } = await openApp("/sign-in?page=/library")
    await askForCode(page)
    // The first box has the focus, and the last digit sends the code.
    await page.keyboard.type(DEMO_CODE)

    await expect.poll(pathOf(page)).toBe("/library")
  })

  it("takes a whole code at once, as from the clipboard", async () => {
    const { page } = await openApp("/sign-in?page=/library")
    await askForCode(page)
    await page.getByLabel("Digit 1 of 6").fill(` ${DEMO_CODE.slice(0, 3)} ${DEMO_CODE.slice(3)}`)

    await expect.poll(pathOf(page)).toBe("/library")
  })

  it("stays on this website, whatever the link says", async () => {
    const { page } = await openApp("/sign-in?page=https://evil.example.com/library")
    await askForCode(page)
    await page.keyboard.type(DEMO_CODE)

    await expect.poll(pathOf(page)).toBe("/runs")
    expect(new URL(page.url()).hostname).toBe("localhost")
  })

  it("starts a new code with the next digit after a wrong one", async () => {
    const { page } = await openApp("/sign-in?page=/library")
    await askForCode(page)
    await page.keyboard.type("999999")
    await page.getByText("This code isn’t right. Check the email.").waitFor()
    await page.keyboard.type(DEMO_CODE)

    await expect.poll(pathOf(page)).toBe("/library")
  })

  it("offers a new code when the old one no longer works", async () => {
    const { page } = await openApp("/sign-in", {
      signIn: answering("/auth/session", () => refuse(410, "This code has expired. Get a new one."))
    })

    await askForCode(page)
    await page.keyboard.type(DEMO_CODE)
    await page.getByText("This code has expired. Get a new one.").waitFor()
    await page.getByRole("button", { name: "Send a new code" }).click()

    await expect.poll(isShown(page.getByText("New code sent."))).toBe(true)
    expect(await page.getByLabel("Digit 1 of 6").inputValue()).toBe("")
    expect(await page.getByText(/^Send a new code in 0:\d\d$/).isVisible()).toBe(true)
  })

  it("confirms the address of someone who comes from GitHub", async () => {
    const { page } = await openApp("/sign-in?confirm=email&page=/library")
    await page.getByText(`We sent a code to ${EMAIL}`).waitFor()
    await page.getByLabel("Digit 1 of 6").focus()
    await page.keyboard.type(DEMO_CODE)

    await expect.poll(pathOf(page)).toBe("/library")
  })

  it("starts over when confirming took too long", async () => {
    const { page } = await openApp("/sign-in?confirm=email", {
      signIn: answering("/auth/email", () => refuse(401, "This took too long. Sign in again."))
    })

    await expect.poll(isShown(page.getByText("You’re not signed in yet. Try again."))).toBe(true)
    await expect.poll(isShown(page.getByRole("link", { name: "Sign in with GitHub" }))).toBe(true)
  })
})

describe("signing out", () => {
  it("leads to the sign-in page", async () => {
    const { page } = await openApp("/library")
    await page.getByRole("button", { name: /^Account/ }).click()
    await page.getByRole("menuitem", { name: "Sign out" }).click()

    await expect.poll(pathOf(page)).toBe("/sign-in")
  })

  it("says when someone is still signed in, and tries again", async () => {
    let answers = 0

    const { page } = await openApp("/library", {
      signIn: answering("/auth/sign-out", () => {
        answers += 1

        return answers === 1
          ? refuse(503, "Sign-in isn’t working right now. Try again in a minute.")
          : new Response(null, { status: 204 })
      })
    })

    await page.getByRole("button", { name: /^Account/ }).click()
    await page.getByRole("menuitem", { name: "Sign out" }).click()
    await page.getByRole("dialog", { name: "You’re still signed in" }).waitFor()
    await page.getByRole("button", { name: "Try again" }).click()

    await expect.poll(pathOf(page)).toBe("/sign-in")
  })

  it("says that a review on this computer has no sign-in", async () => {
    const { page } = await openApp("/library", { signIn: withoutSignIn })
    await page.getByRole("button", { name: /^Account/ }).click()
    await page.getByRole("menuitem", { name: "Sign out" }).click()

    await expect.poll(isShown(page.getByText("Signing in isn’t available yet"))).toBe(true)
    expect(pathOf(page)()).toBe("/library")
  })
})
