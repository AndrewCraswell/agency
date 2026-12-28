import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { BUILDING_STORYBOOK, takingPictures, WAITING_FOR_GITHUB } from "../../../../demo/demoFirstRun.ts"
import type { FirstRun, FirstRunProblem } from "../../../review/model.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const FILE = "/projects/setup/checkin"
const PAGE = `${FILE}/first-run`

const openApp = prepareApp()

const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true })
const currentStep = (page: Page) => page.locator("[aria-current=step]").innerText()

/** Answers with each of these once, and then always with the last. */
function answersWith(...runs: FirstRun[]) {
  let position = 0

  return {
    loadFirstRun: async () => {
      const run = runs[Math.min(position, runs.length - 1)] ?? null
      position += 1

      return run
    }
  }
}

describe("the first run", () => {
  it("starts to wait when GitHub's editor opens, and has a way back to the file", async () => {
    const { page } = await openApp(`${FILE}?on=github`, {
      source: { openSetupPullRequest: async () => ({ kind: "branchRefused" }) }
    })

    await page.getByRole("button", { name: "Open pull request" }).click()
    await page.getByRole("link", { name: "Edit on GitHub" }).click()
    await expect.poll(pathOf(page)).toBe(PAGE)
    await expect.poll(isShown(heading(page, "Waiting for GitHub"))).toBe(true)
    expect(await currentStep(page)).toBe("Open the pull request")

    await page.getByRole("button", { name: "Back to the file" }).click()
    await expect.poll(pathOf(page)).toBe(FILE)
    await expect.poll(() => page.getByRole("radio", { name: /GitHub’s machines/ }).isChecked()).toBe(true)
  })

  it("moves on by itself, and then opens the pictures", async () => {
    const finished = { ...takingPictures(318), step: null, runId: "1042" }
    const source = answersWith(WAITING_FOR_GITHUB, BUILDING_STORYBOOK, takingPictures(214), finished)
    const { page } = await openApp(PAGE, { source })

    await expect.poll(() => currentStep(page)).toBe("Open the pull request")
    await expect.poll(() => currentStep(page), { timeout: 8000 }).toBe("Build Storybook")
    await expect.poll(() => currentStep(page), { timeout: 8000 }).toBe("Take pictures")
    await expect.poll(isShown(page.getByText("214 of 318 stories, about 12 seconds left"))).toBe(true)
    await expect.poll(isShown(page.getByText("In 46 components"))).toBe(true)
    await expect.poll(pathOf(page), { timeout: 8000 }).toMatch(/^\/projects\/checkin\/runs\/1042/)
  })

  it("is where a project opens once its run has started", async () => {
    const { page } = await openApp(FILE, { source: answersWith(BUILDING_STORYBOOK) })

    await expect.poll(pathOf(page)).toBe(PAGE)
    await expect.poll(isShown(heading(page, "Building Storybook"))).toBe(true)
  })

  it("keeps the file open for someone who has to change it", async () => {
    const problem: FirstRunProblem = { kind: "serviceRefused", address: "capture.contoso.com" }
    const { page } = await openApp(`${PAGE}?on=own`, { source: answersWith({ ...BUILDING_STORYBOOK, problem }) })

    await page.getByRole("button", { name: "Use Refracto’s machines" }).click()

    await expect.poll(isShown(heading(page, "Add this job to your file"))).toBe(true)
    await expect.poll(() => page.getByRole("radio", { name: /Refracto’s machines/ }).isChecked()).toBe(true)
    expect(pathOf(page)()).toBe(FILE)
  })

  it("leaves a way on when a run stopped, with no more than the server knows", async () => {
    const stopped: FirstRun = {
      step: "pictures",
      runId: null,
      pullRequest: null,
      buildSeconds: null,
      componentCount: null,
      progress: null,
      storybookUrl: null,
      problem: { kind: "stopped" }
    }

    const { page } = await openApp(FILE, { source: answersWith(stopped) })

    await expect.poll(pathOf(page)).toBe(PAGE)
    await expect.poll(isShown(heading(page, "This run didn’t finish"))).toBe(true)
    await expect.poll(isShown(page.getByText("Push a fix to your branch."))).toBe(true)
    await expect.poll(isShown(page.getByRole("link", { name: "Open GitHub again" }))).toBe(true)

    await page.getByRole("button", { name: "Back to the file" }).click()
    await expect.poll(isShown(heading(page, "Add this job to your file"))).toBe(true)
    expect(pathOf(page)()).toBe(FILE)
  })

  it("keeps what it knew while someone is offline", async () => {
    const { page } = await openApp(PAGE, { source: answersWith(takingPictures(214)) })
    await expect.poll(() => currentStep(page)).toBe("Take pictures")

    await page.context().setOffline(true)
    await expect.poll(isShown(page.getByText("You’re offline. The run goes on."))).toBe(true)
    expect(await currentStep(page)).toBe("Take pictures")

    await page.context().setOffline(false)
    await expect.poll(isShown(page.getByText("You’re offline. The run goes on."))).toBe(false)
  })
})
