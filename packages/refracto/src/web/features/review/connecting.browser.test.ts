import type { Page } from "playwright"
import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { demoSignIn } from "../../../../demo/demoSignIn.ts"
import { ReviewRefusedError } from "../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../review/source.ts"
import type { SignInAnswers } from "../../../review/withoutSignIn.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()
const CONNECT = "/auth/connections/github.com"

/** Leads back from GitHub with one of its answers. */
const answering =
  (connection: string): SignInAnswers =>
  async (request) => {
    const { pathname, searchParams, origin } = new URL(request.url)

    if (pathname !== CONNECT) {
      return demoSignIn(request)
    }

    const page = new URL(searchParams.get("page") ?? "/", origin)
    page.searchParams.set("connection", connection)

    return new Response(null, { status: 302, headers: { location: `${page.pathname}${page.search}` } })
  }

/** Refuses a review until someone came back from GitHub. */
async function approveUnconnected(connection = "connected") {
  let isConnected = false

  const submitReview = vi.fn<ReviewSource["submitReview"]>(async () => {
    if (!isConnected) {
      throw new ReviewRefusedError("notConnected", "Connect your GitHub account to review changes.")
    }
  })

  const answer = answering(connection)

  const { page, goTo } = await openApp("/runs/1041", {
    source: { submitReview },
    signIn: async (request) => {
      isConnected ||= connection === "connected" && new URL(request.url).pathname === CONNECT

      return answer(request)
    }
  })

  await page.getByRole("button", { name: "Approve all" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Approve all" }).click()
  await page.getByRole("button", { name: "Approve run" }).click()
  await page.getByRole("dialog", { name: "Let Refracto save your approval" }).waitFor()

  return { page, goTo, submitReview }
}

const connect = (page: Page) => page.getByRole("link", { name: "Continue to GitHub" }).click()

describe("a review that needs a connected account", () => {
  it("is sent by itself after connecting", async () => {
    const { page, submitReview } = await approveUnconnected()
    await connect(page)

    await expect.poll(isShown(page.getByText("GitHub is connected as alexkim."))).toBe(true)
    await expect.poll(pathOf(page)).toBe("/runs")
    expect(submitReview).toHaveBeenCalledTimes(2)
    expect(submitReview.mock.calls[1]).toEqual(submitReview.mock.calls[0])
  })

  it("isn’t sent when GitHub says no, and can try again", async () => {
    const { page, submitReview } = await approveUnconnected("declined")
    await connect(page)
    const dialog = page.getByRole("dialog", { name: "GitHub didn’t connect" })
    await dialog.waitFor()

    expect(submitReview).toHaveBeenCalledTimes(1)
    expect(new URL(page.url()).searchParams.has("connection")).toBe(false)
    expect(await dialog.getByRole("link", { name: "Try again" }).isVisible()).toBe(true)
  })

  it("isn’t sent by a link from someone else", async () => {
    const { page, goTo, submitReview } = await approveUnconnected()
    await goTo("/runs/1041?connection=connected")

    await expect.poll(isShown(page.getByText("GitHub is connected"))).toBe(true)
    expect(submitReview).toHaveBeenCalledTimes(1)
  })

  it("says only once that it worked when the page then opens a picture", async () => {
    const demo = createDemoSource()
    const loading = Promise.withResolvers<void>()

    const { page } = await openApp("/runs/1041?connection=connected", {
      source: {
        // Who someone is, is known before the run is there.
        async loadRun(id) {
          await loading.promise

          return demo.loadRun(id)
        }
      }
    })

    await page.getByRole("button", { name: /^Account, / }).waitFor()
    loading.resolve()
    await expect.poll(pathOf(page)).toMatch(/^\/runs\/1041\/./)
    await page.locator(".fui-ToastTitle", { hasText: "GitHub is connected" }).first().waitFor()
    // A second one would come together with the picture.
    await page.getByRole("button", { name: "Approve all" }).waitFor()

    expect(await page.locator(".fui-ToastTitle").allTextContents()).toEqual(["GitHub is connected"])
    expect(new URL(page.url()).searchParams.has("connection")).toBe(false)
  })

  it("goes back to the review after Cancel, with every decision", async () => {
    const { page } = await approveUnconnected()
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click()

    await expect.poll(isShown(page.getByRole("dialog", { name: "Approve this run?" }))).toBe(true)
  })
})

describe("someone who can only look", () => {
  it("sees who can approve instead", async () => {
    const { page } = await openApp("/runs/1041", {
      source: {
        submitReview: async () => {
          throw new ReviewRefusedError(
            "cannotPush",
            "Only people who can push to contoso/web-ui can review its changes."
          )
        }
      }
    })

    await page.getByRole("button", { name: "Approve all" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Approve all" }).click()
    await page.getByRole("button", { name: "Approve run" }).click()
    const dialog = page.getByRole("dialog", { name: "Ask someone who can approve" })
    await dialog.waitFor()

    await expect.poll(isShown(dialog.getByRole("listitem").first())).toBe(true)
    expect(await dialog.getByRole("button", { name: "Copy link to this change" }).isVisible()).toBe(true)
  })
})
