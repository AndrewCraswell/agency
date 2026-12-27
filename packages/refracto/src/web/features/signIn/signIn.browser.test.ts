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
