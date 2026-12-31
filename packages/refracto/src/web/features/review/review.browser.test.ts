import { sortBy } from "es-toolkit"
import type { Locator, Page } from "playwright"
import { PNG } from "pngjs"
import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { demoRunParts } from "../../../../demo/demoRunParts.ts"
import { localFolder } from "../../../adapters/localFolder.ts"
import type { CaptureModes } from "../../../contracts/captureMode.ts"
import { createProject } from "../../../fixtures/fakeProject.ts"
import { wholeSource } from "../../../fixtures/wholeSource.ts"
import { createLocalSource } from "../../../review/local/createLocalSource.ts"
import type { RunDetails, RunStorybook, RunSummary } from "../../../review/model.ts"
import { ReplacedRunError } from "../../../review/replacedRunError.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"
import {
  CLOSED_RUN,
  withBlockedStories,
  withChange,
  withClosedPullRequest,
  withKnownFailure,
  withLongTestError,
  withLongReview
} from "../../testing/sources.ts"

const openApp = prepareApp()

const stageOf = (page: Page) => page.getByRole("region", { name: "Comparison" })

/** While a story loads, its page already has the same buttons, but nobody can use them yet. */
const waitForPictures = (page: Page) => stageOf(page).getByRole("img").first().waitFor()

const approveOf = (page: Page) => page.getByRole("button", { name: "Approve", exact: true })

const progressOf = (page: Page) => () =>
  page.getByRole("progressbar", { name: "Reviewed" }).getAttribute("aria-valuetext")

/** The mode of the story that is open. */
const modeOf = (page: Page) => () => new URL(page.url()).searchParams.get("mode")

/** Approves the rest. When that is everything, the last step opens by itself. */
async function approveAll(page: Page) {
  await page.getByRole("button", { name: "Approve all" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Approve all" }).click()
}

interface Version {
  story: string
  modes?: CaptureModes
}

/** Runs Refracto on two versions of a story, and opens what it found. */
async function openRun(before: Version, after: Version) {
  const project = await createProject()
  const capture = ({ story, ...options }: Version) => project.run({ office: story }, options)
  await project.acceptEverything(await capture(before))
  const run = await capture(after)

  const source = wholeSource(
    createLocalSource({
      project: run.project,
      projectDir: project.imagesDir,
      configFile: null,
      blobs: localFolder(project.imagesDir),
      records: project.records,
      readCheckout: async () => run,
      me: { name: "Kat Larsson", email: "kat@example.com" },
      findStorybook: async () => ({ state: "missing" })
    })
  )

  const { page } = await openApp(`/runs/${run.id}/office`, { source })
  await waitForPictures(page)

  return page
}

/** Every button of the bar that isn't fully inside the picture's area, where a small window would cut it off. */
const findCutButtons = (page: Page) => () =>
  page.getByRole("region", { name: "Review", exact: true }).evaluate((bar) => {
    const area = bar.parentElement!.getBoundingClientRect()

    return [...bar.querySelectorAll("button")].flatMap((button) => {
      const { left, right, bottom } = button.getBoundingClientRect()

      return left < area.left || right > area.right || bottom > area.bottom ? [button.textContent] : []
    })
  })

const countRowsOfBar = (page: Page) =>
  page.getByRole("region", { name: "Review", exact: true }).evaluate((bar) => {
    const middles = [...bar.querySelectorAll("button")].map((button) => {
      const { top, height } = button.getBoundingClientRect()

      return Math.round(top + height / 2)
    })

    return new Set(middles).size
  })

/** The bar always has the same buttons, in the same order. */
const BUTTONS = [
  "Zoom out",
  "Zoom",
  "Zoom in",
  "Magnifier",
  "Outline changes",
  "Comment on the picture",
  "Previous",
  "Next",
  "Flaky",
  "Reject",
  "Approve"
]

/** What the buttons of the bar are called, without their shortcuts and the zoom level. */
const namesInBar = (page: Page) =>
  page
    .getByRole("region", { name: "Review", exact: true })
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => (button.ariaLabel ?? button.textContent ?? "").replace(/ \(.\)$|, \d+%$/, ""))
    )

/** Where the buttons of the bar are, without the zoom level, which depends on the picture. */
const placesInBar = (page: Page) =>
  page
    .getByRole("region", { name: "Review", exact: true })
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height } = button.getBoundingClientRect()

        return [x, y, width, height].map(Math.round)
      })
    )

/** The demo project, whose runs only load once the test says so. */
function holdRuns() {
  const demo = createDemoSource()
  const { promise: isReleased, resolve: release } = Promise.withResolvers<void>()

  return {
    release,
    source: {
      async loadRun(id) {
        await isReleased

        return demo.loadRun(id)
      }
    } satisfies Partial<ReviewSource>
  }
}

describe("a run that still loads", () => {
  it.each(["/runs/1042", "/runs/1042/dropdown--open"])("keeps the menu of %s open once it is there", async (url) => {
    const { source, release } = holdRuns()
    const { page } = await openApp(url, { source })
    await page.getByRole("button", { name: "Refresh dialog and buttons" }).click()
    const item = page.getByRole("menuitem", { name: "Copy link" })
    await item.hover()
    expect(await stageOf(page).getByRole("img").count()).toBe(0)

    release()
    await waitForPictures(page)

    expect(await isShown(item)()).toBe(true)
    expect(await item.evaluate((element) => element === document.activeElement)).toBe(true)
  })

  it.each([390, 700, 1024, 1280, 1440])(
    "has the buttons of the bar where they stay in a window of %i pixels",
    async (width) => {
      const { source, release } = holdRuns()
      const { page } = await openApp("/runs/1042/dropdown--open", { source, width })
      await page.getByText("Loading screenshots").waitFor()
      const places = await placesInBar(page)
      expect(await namesInBar(page)).toEqual(BUTTONS)

      release()
      await waitForPictures(page)

      expect(await placesInBar(page)).toEqual(places)
    }
  )
})

describe("reviewing a run", () => {
  it.each([390, 700, 768, 1024, 1264, 1280, 1366, 1440])(
    "keeps every decision in reach in a window of %i pixels",
    async (width) => {
      const { page } = await openApp("/runs/1042/dropdown--open", { width })
      await waitForPictures(page)

      await expect.poll(findCutButtons(page)).toEqual([])
      expect(await countRowsOfBar(page)).toBe(width < 1024 ? 2 : 1)
      expect(await namesInBar(page)).toEqual(BUTTONS)
    }
  )

  it("shows only the icon of a decision in a small window, where its button was", async () => {
    const { page, goTo } = await openApp("/runs/1041/dialog--focus", { width: 1280 })
    const bar = page.getByRole("region", { name: "Review", exact: true })
    await waitForPictures(page)
    const rejectAt = await bar.getByRole("button", { name: "Reject", exact: true }).boundingBox()
    await approveOf(page).click()
    await expect.poll(progressOf(page)).toBe("1 of 5 reviewed")
    await goTo("/runs/1041/dialog--focus")
    await waitForPictures(page)

    const result = bar.getByRole("img", { name: "Approved" })
    await result.hover()
    await expect.poll(isShown(page.getByRole("tooltip", { name: "Approved" }))).toBe(true)
    const { x } = (await result.boundingBox())!
    expect(Math.abs(x - 6 - rejectAt!.x)).toBeLessThan(2)
    expect(await isShown(bar.getByRole("button", { name: "Undo" }))()).toBe(true)
  })

  it("opens at the first screenshot to decide on, and goes back to where someone came from", async () => {
    const { page } = await openApp("/runs")
    await page.getByRole("link", { name: "Continue review" }).first().click()
    await waitForPictures(page)

    expect(pathOf(page)()).toMatch(/^\/runs\/\d+\/[\w-]+$/)
    expect(modeOf(page)()).toBeTruthy()
    await page.goBack()

    await expect.poll(pathOf(page)).toBe("/runs")
  })

  it("approves everything at once, then sends the review", async () => {
    const { page, source } = await openApp("/runs/1041")

    await approveAll(page)
    await page.getByRole("button", { name: "Approve run" }).click()

    await expect.poll(pathOf(page)).toBe("/runs")
    expect(await source.loadRun("1041")).toMatchObject({ outcome: "approved", counts: { approved: 5, open: 0 } })
  })

  it("goes through the screenshots with the keyboard, and asks for a note before it sends a rejection", async () => {
    const { page, source } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)

    await page.keyboard.press("r")
    await expect.poll(modeOf(page)).toBe("light-m")
    expect(pathOf(page)()).toBe("/runs/1041/dialog--focus")
    await page.keyboard.press("a")
    await expect.poll(pathOf(page)).toBe("/runs/1041/popover--focus")
    expect(modeOf(page)()).toBe("light-d")
    await waitForPictures(page)
    await page.keyboard.press("a")
    await expect.poll(modeOf(page)).toBe("dark-d")
    await page.keyboard.press("a")
    await expect.poll(pathOf(page)).toBe("/runs/1041/menu--focus")
    await waitForPictures(page)
    await page.keyboard.press("a")
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("button", { name: "Request changes" }).click()

    await expect.poll(isShown(dialog.getByText("Add a short note"))).toBe(true)
    expect(await source.loadRun("1041")).toMatchObject({ outcome: "review" })

    await dialog.getByRole("textbox").fill("The focus ring is cut off")
    await dialog.getByRole("button", { name: "Request changes" }).click()

    await expect.poll(pathOf(page)).toBe("/runs")
    expect(await source.loadRun("1041")).toMatchObject({ outcome: "rejected", counts: { rejected: 1, approved: 4 } })
  })

  it("tells the people that the note mentions", async () => {
    const { page, source } = await openApp("/runs/1041")
    await approveAll(page)

    await page.getByRole("textbox", { name: "Note (optional)" }).pressSequentially("Nice work, @dais")
    await page.getByRole("option", { name: /Daisy Phillips/ }).click()
    await page.getByRole("button", { name: "Approve run" }).click()

    await expect.poll(pathOf(page)).toBe("/runs")
    expect(await source.listConversations("1041")).toContainEqual(
      expect.objectContaining({
        messages: [
          expect.objectContaining({
            text: "Nice work, @Daisy Phillips",
            mentions: [expect.objectContaining({ id: "daisy" })]
          })
        ]
      })
    )
  })

  it("has no scrollbar around the note on a screen at 150%", async () => {
    const { page } = await openApp("/runs/1041", { isScaled: true })
    await approveAll(page)
    const note = page.getByRole("textbox", { name: "Note (optional)" })
    await note.focus()

    const scrollbars = await note.evaluate(async (field) => {
      const dialog = field.closest('[role="dialog"]')!
      // The line below the note grows for a moment, and only its full width can be too much.
      await Promise.all(dialog.getAnimations({ subtree: true }).map(({ finished }) => finished))

      return [...dialog.querySelectorAll<HTMLElement>("*")].flatMap((part) =>
        getComputedStyle(part).overflowX === "auto" ? [part.offsetHeight - part.clientHeight] : []
      )
    })

    expect(scrollbars).toEqual([0])
  })

  it("invites someone from the note once the review is sent, even if the dialog was closed in between", async () => {
    const invite = vi.fn<ReviewSource["invite"]>().mockResolvedValue()
    const { page } = await openApp("/runs/1041", { source: { invite } })
    await approveAll(page)
    const dialog = page.getByRole("dialog")
    await page.getByRole("textbox", { name: "Note (optional)" }).pressSequentially("Can you check this, @isaac")
    await page.getByRole("option", { name: /Isaac Fielder/ }).click()
    await dialog.getByRole("button", { name: "Invite" }).click()

    await dialog.getByRole("button", { name: "Keep reviewing" }).click()
    await dialog.waitFor({ state: "hidden" })
    expect(invite).not.toHaveBeenCalled()
    await page.getByRole("button", { name: "Submit review" }).click()
    await dialog.getByText("Isaac gets an invite.").waitFor()
    await dialog.getByRole("button", { name: "Approve run" }).click()

    await expect.poll(pathOf(page)).toBe("/runs")
    await expect.poll(() => invite.mock.calls).toEqual([["isaac.fielder@contoso.com"]])
  })

  it("puts a decision back when the person undoes it, and shows that screenshot again", async () => {
    const { page } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)

    await approveOf(page).click()
    await expect.poll(progressOf(page)).toBe("1 of 5 reviewed")
    expect(modeOf(page)()).toBe("light-m")
    await page.getByRole("button", { name: "Undo" }).click()

    await expect.poll(progressOf(page)).toBe("0 of 5 reviewed")
    await expect.poll(modeOf(page)).toBe("light-d")
  })

  it("shows the message about a decision above the progress and the buttons beside it", async () => {
    const { page } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await approveOf(page).click()
    const message = page.locator(".fui-Toast", { hasText: "Approved" })
    await message.waitFor()

    const { y: progressTop } = (await page.getByRole("progressbar", { name: "Reviewed" }).boundingBox())!
    const { y: zoomTop } = (await page.getByRole("button", { name: "Zoom out" }).boundingBox())!
    await expect
      .poll(async () => {
        const { y, height } = (await message.boundingBox())!

        return y + height
      })
      .toBeLessThan(Math.min(progressTop, zoomTop))
  })

  it.each([390, 700, 1024, 1440])(
    "keeps the message about a decision away from the bar in a window of %i pixels",
    async (width) => {
      const { page } = await openApp("/runs/1042/card--elevated", { width })
      await waitForPictures(page)
      await approveOf(page).click()
      const message = page.locator(".fui-Toast", { hasText: "Approved" })
      await message.waitFor()

      const bar = (await page.getByRole("region", { name: "Review", exact: true }).boundingBox())!
      await expect
        .poll(async () => {
          const { y, height } = (await message.boundingBox())!

          return y + height
        })
        .toBeLessThan(bar.y)
    }
  )

  it("has nothing to approve in a mode without a change", async () => {
    const { page } = await openApp("/runs/1042/switch--checked?mode=light-d")
    const modes = page.getByRole("region", { name: "Modes" })
    await waitForPictures(page)
    await expect.poll(() => modes.getByRole("button", { pressed: true }).textContent()).toContain("No change")
    const progress = await progressOf(page)()

    expect(await page.getByRole("button", { name: /^(Approve|Reject)$/ }).count()).toBe(0)
    await page.keyboard.press("a")
    expect(await progressOf(page)()).toBe(progress)

    await modes.getByRole("button", { name: /Dark/ }).click()
    await expect.poll(isShown(approveOf(page))).toBe(true)
  })

  it("names the mode beside the story, also after someone opens another one", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    await waitForPictures(page)
    const header = page.locator("[data-part=story-header]")
    await header.getByText("Light Desktop", { exact: true }).waitFor()

    await page.getByRole("region", { name: "Modes" }).getByRole("button", { name: /^Dark/ }).click()

    await expect.poll(isShown(header.getByText("Dark Desktop", { exact: true }))).toBe(true)
  })

  it("says how much each mode changed", async () => {
    const { page } = await openApp("/runs/1042/switch--checked")
    const modes = page.getByRole("region", { name: "Modes" })

    await expect
      .poll(() => modes.getByRole("button", { pressed: true }).textContent())
      .toContain("Dark Desktop1280\u00a0×\u00a08002.34%")
    expect(await modes.getByRole("button", { pressed: false }).textContent()).toContain("No change")
  })

  it("shows where a test failed, and why", async () => {
    const { page } = await openApp("/runs/1042/dialog--default")
    const steps = page.getByRole("list", { name: "Steps" })

    await expect.poll(() => steps.locator("[aria-current=step]").textContent()).toBe("Expect “Success”5.02 s")
    expect(await steps.getByRole("img", { name: "Passed" }).count()).toBe(3)
    expect(await steps.getByRole("img", { name: "Skipped" }).count()).toBe(2)
    await page.getByText("heading “Submit form?”", { exact: true }).waitFor()
    await page.getByRole("button", { name: "Dialog.stories.tsx:42" }).waitFor()
    await page.getByText("Can’t be approved until this test passes.").waitFor()
  })

  it.each([1440, 420])("keeps a long error above the bar in a window of %i pixels, and scrolls it", async (width) => {
    const { page } = await openApp("/runs/1042/dialog--default", {
      width,
      source: withLongTestError(createDemoSource())
    })

    const reason = page.getByRole("region", { name: "Why the test failed" })
    const lastLine = reason.getByText("</ul>")
    const topOf = async (part: Locator) => (await part.boundingBox())!.y
    await reason.waitFor()
    await waitForPictures(page)

    const { y, height } = (await reason.boundingBox())!
    expect(y + height).toBeLessThan(await topOf(page.getByRole("region", { name: "Review", exact: true })))

    const start = await topOf(lastLine)
    await reason.press("Space")
    await expect.poll(() => topOf(lastLine)).toBeLessThan(start)
  })

  it("shows the reason only while people look at the test", async () => {
    const { page } = await openApp("/runs/1042/dialog--default")
    const reason = page.getByRole("region", { name: "Why the test failed" })
    await reason.waitFor()

    await page.getByRole("tab", { name: "Visual" }).click()

    await expect.poll(() => reason.count()).toBe(0)
  })

  it("lists the accessibility checks that a story passes", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    await page.getByRole("tab", { name: "Accessibility" }).click()

    const passed = page.getByRole("list", { name: "Passed" }).getByRole("listitem")
    await expect
      .poll(() => passed.first().textContent())
      .toBe("ARIA attributes existaria-valid-attrWCAG 4.1.2Level A6 elements")
    expect(await passed.count()).toBe(14)
  })

  it("opens another accessibility issue with the space bar", async () => {
    const { page } = await openApp("/runs/1042/button--form")
    const second = page.getByRole("checkbox", { name: "Show issue 2 on the picture" })

    await page.getByText("Add an aria-label such as “Send”.").waitFor()
    await second.press("Space")

    await page.getByText("Set aria-checked to match the switch.").waitFor()
    expect(await second.isChecked()).toBe(true)
    expect(await page.getByText("Add an aria-label such as “Send”.").count()).toBe(0)
  })

  it("holds back a story with new accessibility issues until someone ignores each one, with a reason", async () => {
    const { page } = await openApp("/runs/1042/button--form")
    await expect.poll(() => approveOf(page).getAttribute("aria-disabled")).toBe("true")

    await page.keyboard.press("a")
    await expect.poll(pathOf(page)).toBe("/runs/1042/button--form")

    const ignore = page.getByRole("button", { name: "Ignore", exact: true })
    expect(await page.getByRole("button", { name: /accept/i }).count()).toBe(0)

    for (const issue of ["Icon button has no name", "Switch is missing its state"]) {
      // Only the first new issue is open, and ignoring it opens the next one.
      await page.getByText(issue).waitFor()
      await ignore.click()
      expect(await page.getByRole("button", { name: "Ignore issue" }).getAttribute("aria-disabled")).toBe("true")
      await page.getByRole("combobox", { name: "Reason" }).click()
      await page.getByRole("option", { name: "Fix is planned" }).click()
      await page.getByRole("button", { name: "Ignore issue" }).click()
      await expect.poll(() => page.getByText(issue).count()).toBe(0)
    }

    expect(await ignore.count()).toBe(0)
    await page.getByRole("button", { name: "Ignored" }).click()
    expect(await page.getByText("Fix is planned").count()).toBe(2)
    // Someone ignored this one before the review.
    expect(await page.getByText("Only used in Storybook").count()).toBe(1)

    const mode = modeOf(page)()
    await approveOf(page).click()
    await expect.poll(modeOf(page)).not.toBe(mode)
    expect(pathOf(page)()).toBe("/runs/1042/button--form")
  })

  it("says why an issue was ignored in the terminal or another browser, in each mode", async () => {
    const link = `https://example.com/issues/${"1".repeat(80)}`

    const { page, goTo } = await openApp("/runs/1042/button--form?mode=dark-d", {
      width: 420,
      source: withChange("button--form", ({ issues }) => ({
        issues: issues.slice(0, 1).map((issue) => ({
          ...issue,
          states: { "light-d": "new", "dark-d": "ignored", "hc-d": "ignored" },
          reasons: { "dark-d": `The brand needs this color, see ${link}`, "hc-d": "Not a real issue" }
        }))
      }))(createDemoSource())
    })

    const openIgnored = async () => {
      await page.getByRole("button", { name: "Details" }).click()
      await page.getByRole("tab", { name: "Accessibility" }).click()
      await page.getByRole("button", { name: "Ignored" }).click()
    }

    await openIgnored()
    const row = page.getByRole("listitem").filter({ hasText: "The brand needs this color" })
    await row.waitFor()
    expect(await row.evaluate(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)).toBe(true)

    await goTo("/runs/1042/button--form?mode=hc-d")
    await openIgnored()
    await page.getByText("Not a real issue").waitFor()
    expect(await page.getByText("The brand needs this color").count()).toBe(0)
  })

  it("is done with a mode where only an issue is new once someone ignores that issue", async () => {
    const [issue] = (await createDemoSource().loadRun("1042"))!.changes.find(({ id }) => id === "button--form")!.issues

    const { page } = await openApp("/runs/1041", {
      source: withChange("menu--focus", ({ shots }) => ({
        issues: [{ ...issue!, states: { [shots[0]!.id]: "new" as const }, boxes: { [shots[0]!.id]: [] } }],
        shots: shots.map((shot) => ({ ...shot, isChanged: false, toDecide: "issues" as const }))
      }))(createDemoSource())
    })

    await page.getByRole("list", { name: "Needs attention" }).getByText("Menu").click()
    await waitForPictures(page)
    await expect.poll(() => approveOf(page).getAttribute("aria-disabled")).toBe("true")

    await page.getByRole("button", { name: "Ignore", exact: true }).click()
    await page.getByRole("combobox", { name: "Reason" }).click()
    await page.getByRole("option", { name: "Fix is planned" }).click()
    await page.getByRole("button", { name: "Ignore issue" }).click()

    await expect.poll(progressOf(page)).toBe("1 of 5 reviewed")
    await expect.poll(pathOf(page)).not.toBe("/runs/1041/menu--focus")
  })

  it("reaches the last story of a large component and the last page of approved stories", async () => {
    const { page } = await openApp("/runs/1041/menu--1", { source: withLongReview(createDemoSource()) })
    const list = page.getByRole("list", { name: "Changes" })
    await list.getByRole("button", { name: "Show 99 more" }).click()
    await list.getByRole("link", { name: "Item 100" }).click()
    await expect.poll(pathOf(page)).toBe("/runs/1041/menu--100")

    await page.getByRole("button", { name: "101 approved" }).click()
    const drawer = page.getByRole("dialog")
    await expect.poll(isShown(drawer.getByRole("button", { name: "Toolbar 1" }))).toBe(true)
  })

  it("reopens an issues-only screenshot after Undo in a paged review", async () => {
    const { page } = await openApp("/runs/1041/menu--focus", { source: withLongReview(createDemoSource()) })
    await page.getByRole("button", { name: "Ignore", exact: true }).click()
    await page.getByRole("combobox", { name: "Reason" }).click()
    await page.getByRole("option", { name: "Fix is planned" }).click()
    await page.getByRole("button", { name: "Ignore issue" }).click()
    await expect.poll(progressOf(page)).toBe("102 of 202 reviewed")
    await expect.poll(pathOf(page)).toBe("/runs/1041/menu--1")

    await page.getByRole("button", { name: "Undo", exact: true }).click()
    await expect.poll(progressOf(page)).toBe("101 of 202 reviewed")
    await expect.poll(pathOf(page)).toBe("/runs/1041/menu--focus")
    await expect.poll(isShown(page.getByRole("button", { name: "Ignore", exact: true }))).toBe(true)
  })

  it("keeps the decisions and says why the review can’t be sent", async () => {
    const reason =
      "This run is from the branch new-avatars, but main is checked out. Switch to new-avatars, then try again."

    const { page } = await openApp("/runs/1041", {
      source: {
        submitReview: async () => {
          throw new Error(reason)
        }
      }
    })

    await approveAll(page)
    await page.getByRole("button", { name: "Approve run" }).click()

    const dialog = page.getByRole("dialog")
    await dialog.getByText("Your review wasn’t sent.").waitFor()
    const edges = await Promise.all([dialog, dialog.getByText(reason)].map((part) => part.boundingBox()))
    const [dialogEnd, reasonEnd] = edges.map((box) => box!.x + box!.width)
    expect(reasonEnd).toBeLessThan(dialogEnd!)
    await page.getByRole("button", { name: "Keep reviewing" }).click()
    await expect.poll(progressOf(page)).toBe("5 of 5 reviewed")
  })

  it("won’t approve a story whose picture didn’t load", async () => {
    const { page, goTo } = await openApp("/runs")
    await page.route("**/pictures/dropdown-open.png", (route) => route.abort())
    await goTo("/runs/1042/dropdown--open")

    await expect.poll(isShown(page.getByText("This screenshot didn’t load"))).toBe(true)
    expect(await page.getByRole("button", { name: "Approve", exact: true }).first().getAttribute("aria-disabled")).toBe(
      "true"
    )
  })
})

describe("several selected stories", () => {
  const selectionOf = (page: Page) => page.getByRole("region", { name: "Selection" })
  const select = (page: Page, name: string) => page.getByRole("checkbox", { name: `Select ${name}` }).click()

  it("are approved in every mode that changed, and undone at once", async () => {
    const { page } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await select(page, "Dialog focus on open")
    await select(page, "Menu first item focused")
    await selectionOf(page).getByText("2 selected").waitFor()
    expect(await page.getByRole("button", { name: "Approve all" }).count()).toBe(0)

    await selectionOf(page).getByRole("button", { name: "Approve selected" }).click()

    await expect.poll(pathOf(page)).toBe("/runs/1041/popover--focus")
    await expect.poll(progressOf(page)).toBe("3 of 5 reviewed")
    expect(await selectionOf(page).count()).toBe(0)
    expect(await page.getByRole("checkbox", { name: "Select Dialog focus on open" }).count()).toBe(0)
    await page.getByRole("button", { name: "Undo" }).first().click()

    await expect.poll(progressOf(page)).toBe("0 of 5 reviewed")
  })

  it("can’t be approved while something holds one of them up, and the hint names it", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    await waitForPictures(page)
    await select(page, "Tabs vertical")
    await select(page, "Dialog default")

    const approve = selectionOf(page).getByRole("button", { name: "Approve selected" })
    await expect.poll(() => approve.getAttribute("aria-disabled")).toBe("true")
    await approve.hover()

    await page.getByText("Dialog default: A test failed, so this can’t be approved").waitFor()
    await select(page, "Dialog default")
    await expect.poll(() => approve.getAttribute("aria-disabled")).toBe(null)
  })

  it("are picked with the space bar, while Enter still opens a story", async () => {
    const { page } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    const item = page.getByRole("link", { name: "Popover" })

    await item.focus()
    await page.keyboard.press("Space")

    await selectionOf(page).getByText("1 selected").waitFor()
    expect(pathOf(page)()).toBe("/runs/1041/dialog--focus")
    await page.keyboard.press("Enter")
    await expect.poll(pathOf(page)).toBe("/runs/1041/popover--focus")
    await selectionOf(page).getByRole("button", { name: "Clear selection" }).click()
    await page.getByRole("button", { name: "Approve all" }).waitFor()
  })

  it("are marked as flaky together, and nobody waits for them any more", async () => {
    const { page, source } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await select(page, "Dialog focus on open")
    await select(page, "Menu first item focused")

    await selectionOf(page).getByRole("button", { name: "Mark as flaky" }).click()

    await expect.poll(progressOf(page)).toBe("0 of 2 reviewed")
    await expect.poll(pathOf(page)).toBe("/runs/1041/popover--focus")
    await expect.poll(() => selectionOf(page).count()).toBe(0)
    const run = await source.loadRun("1041")
    expect(run?.changes.map(({ flaky }) => flaky !== null)).toEqual([true, false, true])
  })

  it("can be decided on in a small window without scrolling past the whole list", async () => {
    const { page } = await openApp("/runs/1042/button--primary", { width: 420 })
    await waitForPictures(page)

    await select(page, "Button primary")

    const box = await selectionOf(page).getByRole("button", { name: "Approve selected" }).boundingBox()
    expect(box).not.toBeNull()
    expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThan(900)
  })

  it("can be all stories of a component in a long list", async () => {
    const demo = createDemoSource({ isCrowded: true })
    const loadRun = vi.fn<ReviewSource["loadRun"]>((id) => demo.loadRun(id))
    const { page } = await openApp("/runs/1050", { source: { ...demo, loadRun } })
    await waitForPictures(page)
    const every = page.getByRole("checkbox", { name: /^Select every / }).first()

    await every.click()
    await selectionOf(page)
      .getByText(/^\d+ selected$/)
      .waitFor()

    expect(await every.isChecked()).toBe(true)
    await page.keyboard.press("j")
    await expect.poll(pathOf(page)).toBe("/runs/1050/dialog--default")
    await expect.poll(() => every.isChecked()).toBe(true)
    expect(loadRun).not.toHaveBeenCalled()
  })
})

describe("a story that nobody can approve", () => {
  const openBlocked = (url: string) => openApp(url, { source: withBlockedStories(createDemoSource()) })

  it("says that the approved picture is missing, and doesn’t call the story new", async () => {
    const { page } = await openBlocked("/runs/1042/button--primary")
    await waitForPictures(page)

    await page.getByRole("heading", { name: "Nothing to compare with" }).waitFor()
    await expect
      .poll(isShown(page.getByText(/^The approved picture isn’t on this computer\. To get it back, run/)))
      .toBe(true)
    await expect.poll(isShown(page.getByText("refracto approve button--primary", { exact: true }))).toBe(true)
    expect(await stageOf(page).getByText("New", { exact: true }).count()).toBe(0)
    expect(await stageOf(page).getByText("After", { exact: true }).count()).toBe(1)

    const progress = await progressOf(page)()
    await page.keyboard.press("a")
    await page.getByRole("button", { name: "Approve", exact: true }).click({ force: true })
    expect(await progressOf(page)()).toBe(progress)
    expect(pathOf(page)()).toBe("/runs/1042/button--primary")
  })

  it("stays open when someone approves the rest", async () => {
    const { page } = await openBlocked("/runs/1042")
    const attention = page.getByRole("list", { name: "Needs attention" })

    await approveAll(page)

    await expect.poll(isShown(attention.getByRole("img", { name: "Blocked by a missing picture" }))).toBe(true)
    await expect.poll(isShown(attention.getByRole("img", { name: "Blocked by a failed story" }))).toBe(true)
    expect(await page.getByRole("list", { name: "Changes" }).count()).toBe(0)
  })

  it("keeps the line breaks of the error of a story that didn’t render", async () => {
    const { page } = await openBlocked("/runs/1042/tabs--vertical")
    const details = page.getByText("TypeError: Cannot read properties of undefined")
    await details.waitFor()

    expect(
      await details.evaluate((element) => element instanceof HTMLElement && element.innerText.split("\n"))
    ).toHaveLength(2)
    expect(await page.getByText(/tests? failed/i).count()).toBe(0)
  })
})

describe("a flaky story", () => {
  const flakyOf = (page: Page) => page.getByRole("button", { name: "Flaky", exact: true })

  it("is marked in the bar over the picture, and waits for nobody until someone takes the mark away", async () => {
    const { page, source, goTo } = await openApp("/runs/1041/dialog--focus")
    const isFlaky = async () => (await source.loadRun("1041"))?.changes.map(({ flaky }) => flaky !== null)
    await waitForPictures(page)

    await flakyOf(page).click()

    await expect.poll(pathOf(page)).toBe("/runs/1041/popover--focus")
    expect(await isFlaky()).toEqual([true, false, false])

    await goTo("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await expect.poll(() => flakyOf(page).getAttribute("aria-pressed")).toBe("true")
    expect(await namesInBar(page)).toEqual(BUTTONS)
    expect(await progressOf(page)()).toBe("0 of 3 reviewed")
    await flakyOf(page).click()

    await expect.poll(() => flakyOf(page).getAttribute("aria-pressed")).toBe("false")
    await expect.poll(progressOf(page)).toBe("0 of 5 reviewed")
    expect(await isFlaky()).toEqual([false, false, false])
  })

  it("can still be approved, and keeps its mark", async () => {
    const { page, source, goTo } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await flakyOf(page).click()
    await expect.poll(pathOf(page)).toBe("/runs/1041/popover--focus")
    await goTo("/runs/1041/dialog--focus")
    await waitForPictures(page)

    await approveOf(page).click()
    await expect.poll(progressOf(page)).toBe("1 of 4 reviewed")
    await goTo("/runs/1041/dialog--focus")

    await expect.poll(isShown(stageOf(page).getByText("Approved"))).toBe(true)
    expect(await flakyOf(page).getAttribute("aria-pressed")).toBe("true")
    await approveAll(page)
    await page.getByRole("button", { name: "Approve run" }).click()
    await expect.poll(pathOf(page)).toBe("/runs")
    const run = await source.loadRun("1041")
    expect(run?.changes[0]).toMatchObject({
      shots: [{ verdict: "approved" }, { verdict: null }],
      flaky: { evidence: null }
    })
  })

  describe("in a run where nothing else changed", () => {
    async function openFlakyRun() {
      const submitReview = vi.fn<ReviewSource["submitReview"]>(async () => undefined)
      const demo = createDemoSource()

      const { page } = await openApp("/runs/1041/dialog--focus", {
        source: {
          ...demo,
          submitReview,
          async loadRun(id) {
            const run = (await demo.loadRun(id))!
            const changes = run.changes.slice(0, 1).map((change) => ({ ...change, flaky: { evidence: null } }))

            return { ...run, changes, outcome: "unchanged", counts: { changed: 0, approved: 0, rejected: 0, open: 0 } }
          }
        }
      })

      await waitForPictures(page)

      return { page, submitReview }
    }

    it("can still be approved", async () => {
      const { page, submitReview } = await openFlakyRun()
      expect(await page.getByRole("button", { name: "Approve run" }).count()).toBe(0)

      await approveOf(page).click()
      await page.getByRole("button", { name: "Approve run" }).click()

      await expect
        .poll(() => submitReview.mock.lastCall?.[1].verdicts)
        .toEqual({ "dialog--focus": { "light-d": "approved" } })
    })

    it("can be selected and approved in every mode", async () => {
      const { page, submitReview } = await openFlakyRun()

      await page.getByRole("checkbox", { name: "Select Dialog focus on open" }).click()
      await page.getByRole("button", { name: "Approve selected" }).click()
      await page.getByRole("button", { name: "Approve run" }).click()

      await expect
        .poll(() => submitReview.mock.lastCall?.[1].verdicts)
        .toEqual({ "dialog--focus": { "light-d": "approved", "light-m": "approved" } })
    })
  })

  it("keeps an approval that was there before the mark, and counts it once", async () => {
    const { page, goTo } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await approveOf(page).click()
    await expect.poll(progressOf(page)).toBe("1 of 5 reviewed")
    await approveOf(page).click()
    await expect.poll(progressOf(page)).toBe("2 of 5 reviewed")
    await goTo("/runs/1041/dialog--focus")
    await stageOf(page).getByText("Approved").waitFor()

    await flakyOf(page).click()

    await expect.poll(() => flakyOf(page).getAttribute("aria-pressed")).toBe("true")
    await expect.poll(progressOf(page)).toBe("2 of 5 reviewed")
    expect(await isShown(stageOf(page).getByText("Approved"))()).toBe(true)
    await flakyOf(page).click()
    await expect.poll(() => flakyOf(page).getAttribute("aria-pressed")).toBe("false")
    await expect.poll(progressOf(page)).toBe("2 of 5 reviewed")
  })

  it("isn’t rejected any more once someone marks it", async () => {
    const { page, goTo } = await openApp("/runs/1041/dialog--focus")
    await waitForPictures(page)
    await page.getByRole("button", { name: "Reject", exact: true }).click()
    await expect.poll(progressOf(page)).toBe("1 of 5 reviewed")
    await goTo("/runs/1041/dialog--focus")
    await stageOf(page).getByText("Rejected").waitFor()

    await flakyOf(page).click()

    await expect.poll(progressOf(page)).toBe("0 of 3 reviewed")
  })

  it("can’t be a new one that failed before it had an approved picture", async () => {
    const failsFirst = withChange("dialog--focus", ({ shots }) => ({
      status: "changed",
      shots: shots.map((shot) => ({ ...shot, before: null, isNew: true, hasFailed: true, toDecide: "picture" }))
    }))

    const { page } = await openApp("/runs/1041/dialog--focus", { source: failsFirst(createDemoSource()) })
    await waitForPictures(page)

    await expect.poll(() => flakyOf(page).getAttribute("aria-disabled")).toBe("true")
    await page.getByRole("checkbox", { name: "Select Dialog focus on open" }).click()

    const mark = page.getByRole("region", { name: "Selection" }).getByRole("button", { name: "Mark as flaky" })
    await expect.poll(() => mark.getAttribute("aria-disabled")).toBe("true")
  })

  it("can’t be one that is new, because it has no baseline to keep the mark in", async () => {
    const { page } = await openApp("/runs/1042/menu--nested")
    await waitForPictures(page)

    await expect.poll(() => flakyOf(page).getAttribute("aria-disabled")).toBe("true")
    await flakyOf(page).hover()
    await expect.poll(isShown(page.getByText("A new story can’t be flaky yet"))).toBe(true)
    expect(await namesInBar(page)).toEqual(BUTTONS)
  })
})

describe("a story that already fails on main", () => {
  const openWithFailure = (url: string) => {
    const demo = createDemoSource()

    return openApp(url, { source: { ...demo, ...withKnownFailure(demo) } })
  }

  const knownOf = (page: Page) => page.getByRole("list", { name: "Already failing on main" })

  it("is shown apart, and needs no decision before the review is sent", async () => {
    const { page, source } = await openWithFailure("/runs/1041")

    await expect.poll(isShown(knownOf(page).getByText("Dialog", { exact: true }))).toBe(true)
    await approveAll(page)
    await page.getByRole("button", { name: "Approve run" }).click()

    await expect.poll(pathOf(page)).toBe("/runs")
    expect(await source.loadRun("1041")).toMatchObject({ outcome: "approved" })
  })

  it("can still be looked at when nothing else changed", async () => {
    const { page } = await openWithFailure("/runs/1040")

    await expect.poll(isShown(knownOf(page).getByText("Dialog", { exact: true }))).toBe(true)
    await expect.poll(isShown(page.getByText("heading “Submit form?”", { exact: true }))).toBe(true)
    await expect.poll(isShown(stageOf(page).getByText("Already failing on main"))).toBe(true)
    expect(await page.getByRole("button", { name: "Approve", exact: true }).count()).toBe(0)
  })
})

it("opens a story in the Storybook of its own run, and says so when that one is gone", async () => {
  const demo = createDemoSource()

  const { page, goTo } = await openApp("/runs/1041/dialog--focus", {
    source: {
      async loadRun(id) {
        const run = await demo.loadRun(id)

        const storybook: RunStorybook =
          id === "1041" ? { state: "ready", url: "/storybooks/1041" } : { state: "replaced" }

        return run && { ...run, storybook }
      }
    }
  })

  const link = page.getByRole("menuitem", { name: "Open in Storybook" })
  const openMenu = () => page.getByRole("button", { name: "More for this story" }).click()
  await waitForPictures(page)
  await openMenu()

  const opened = page.waitForEvent("popup")
  await link.click()
  await expect.poll(async () => new URL((await opened).url()).pathname).toBe("/storybooks/1041/")
  expect(new URL((await opened).url()).searchParams.get("path")).toBe("/story/dialog--focus")

  await goTo("/runs/1042/button--primary")
  await waitForPictures(page)
  await openMenu()

  expect(await link.getAttribute("aria-disabled")).toBe("true")
  await expect.poll(isShown(link.getByText("The saved Storybook is from another run"))).toBe(true)

  await page.keyboard.press("Escape")
  await page.keyboard.press("s")

  await expect.poll(isShown(page.getByText("The saved Storybook is from another run"))).toBe(true)
  expect(page.context().pages()).toHaveLength(2)
})

describe("comparing two pictures", () => {
  it("moves the slider with the mouse and the keyboard", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    await page.getByRole("radio", { name: "Slider" }).click()
    const handle = page.getByRole("slider", { name: /Divider/ })
    const picture = (await stageOf(page).getByRole("img").first().boundingBox())!
    const start = (await handle.boundingBox())!

    await page.mouse.move(start.x + start.width / 2, start.y + 60)
    await page.mouse.down()
    await page.mouse.move(picture.x + picture.width / 4, start.y + 60, { steps: 4 })
    await page.mouse.up()
    const afterDrag = Number(await handle.getAttribute("aria-valuenow"))

    expect(afterDrag).toBeGreaterThan(20)
    expect(afterDrag).toBeLessThan(30)

    await handle.press("ArrowRight")
    expect(Number(await handle.getAttribute("aria-valuenow"))).toBeGreaterThan(afterDrag)
  })

  it("marks the pixels that differ, and fewer of them when it is less sensitive", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    await page.getByRole("radio", { name: "Difference" }).click()
    await expect.poll(() => countMarked(page)).toBeGreaterThan(500)
    const before = await countMarked(page)

    await page.getByRole("slider", { name: "Sensitivity" }).press("Home")

    await expect.poll(() => countMarked(page)).toBeLessThan(before)
  })

  it("magnifies both pictures at the pointer, also when the wheel makes the lens stronger", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    await waitForPictures(page)
    await page.getByRole("button", { name: "Magnifier (M)" }).click()

    const { x, y, width, height } = (await stageOf(page)
      .getByRole("img", { name: /after$/ })
      .boundingBox())!

    await page.mouse.move(x + width / 4, y + height / 2)
    const lenses = page.locator("[data-custom=magnifier]")
    const widthInLens = async () => (await lenses.last().locator("img").boundingBox())!.width

    await expect.poll(() => lenses.count()).toBe(2)
    const before = await widthInLens()
    expect(before).toBeGreaterThan(width)

    await page.mouse.wheel(0, -200)

    await expect.poll(widthInLens).toBeGreaterThan(before)
    const lens = (await lenses.last().boundingBox())!
    const picture = (await lenses.last().locator("img").boundingBox())!
    // The same quarter of the picture is still in the middle of the lens.
    expect((lens.x + lens.width / 2 - picture.x) / picture.width).toBeCloseTo(0.25, 1)
  })

  it("covers a small picture until it is there", async () => {
    const { page } = await openApp("/runs")
    const arrival = Promise.withResolvers<void>()
    await page.route(/\/pictures\//, async (route) => {
      await arrival.promise
      await route.continue()
    })
    await page.goto(new URL("/runs/1042", page.url()).href)
    const cover = page.getByRole("main").locator("[data-custom=picture] > img + span").first()
    await expect.poll(() => cover.count()).toBe(1)
    const opacity = () => cover.evaluate((element) => getComputedStyle(element).opacity)

    expect(await opacity()).toBe("1")

    arrival.resolve()

    await expect.poll(opacity).toBe("0")
  })

  it("pins a comment to the place someone clicks", async () => {
    const { page, source } = await openApp("/runs/1042/button--primary")
    await waitForPictures(page)
    await page.getByRole("button", { name: "Comment on the picture (C)" }).click()
    const picture = stageOf(page).getByRole("img", { name: /after$/ })
    const { width, height } = (await picture.boundingBox())!
    await picture.click({ position: { x: width / 4, y: height / 2 }, force: true })
    await page.getByRole("textbox", { name: "Comment", exact: true }).fill("Check this")
    await page.getByRole("button", { name: "Send" }).click()

    await expect.poll(isShown(page.getByText("Comment added"))).toBe(true)
    const conversations = await source.listConversations("1042")
    const place = conversations.find(({ messages }) => messages[0]?.text === "Check this")?.place
    expect(place?.x).toBeCloseTo(0.25, 1)
    expect(place?.y).toBeCloseTo(0.5, 1)
  })
})

describe("a project that names its own modes", () => {
  it("shows each name from the settings, also when two have the same theme and one is gone", async () => {
    const dark = { viewport: { width: 390, height: 300 }, colorScheme: "dark" } as const
    const modes = { "dark-mobile": dark, "Phone, dark": dark }
    const tablet = { viewport: { width: 820, height: 300 } }

    const page = await openRun(
      { story: "root.textContent = 'Seattle'", modes: { ...modes, "light-tablet": tablet } },
      { story: "root.textContent = 'Seattle and Redmond'", modes }
    )

    const buttons = page.getByRole("region", { name: "Modes" }).getByRole("button")
    const shown = (await buttons.allInnerTexts()).map((text) => text.split("\n").slice(0, 2))

    expect(sortBy(shown, [([name]) => name])).toEqual([
      ["Dark Mobile", "390\u00a0×\u00a0300"],
      ["Light Tablet", "Removed"],
      ["Phone, dark", "390\u00a0×\u00a0300"]
    ])

    await buttons.filter({ hasText: "Phone, dark" }).click()
    const header = page.locator("[data-part=story-header]")
    await expect.poll(isShown(header.getByText("Phone, dark", { exact: true }))).toBe(true)
  })

  it("wraps a long name on a phone instead of cutting it off", async () => {
    const name = "highContrastWithLargeText".repeat(3)

    const { page } = await openApp("/runs/1042/button--primary", {
      width: 390,
      source: withChange("button--primary", ({ shots }) => ({
        shots: shots.map((shot) => ({ ...shot, modeName: name }))
      }))(createDemoSource())
    })

    const menu = page.getByRole("button", { name })
    await menu.waitFor()
    const { x, width } = (await menu.boundingBox())!

    expect(x + width).toBeLessThanOrEqual(390)
    expect(await menu.evaluate(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)).toBe(true)
  })
})

describe("a story with an ignored element", () => {
  const PAGE_COLOR = [255, 240, 200]
  const TITLE_HEIGHT = 40
  const ELEMENT_WIDTH = 200
  const STRIPE_COLOR = [196, 43, 28]

  /** Wide enough for two lines, on the screen. */
  const STRIPES_SIZE = 16

  /** A page with a color of its own. When the green element is high, the page is larger than the window. */
  const office = (color: string, height: number, content = "", titleHeight = TITLE_HEIGHT) => `
    document.body.style.cssText = "margin: 0; background: rgb(${PAGE_COLOR.join()})"
    root.innerHTML = ${JSON.stringify(
      `<h1 style="margin: 0; height: ${titleHeight}px; color: ${color}">Seattle</h1>
       <div data-refracto-ignore style="width: ${ELEMENT_WIDTH}px; height: ${height}px; background: rgb(0, 160, 0)">${content}</div>`
    )}`

  const stripesOf = (page: Page) => stageOf(page).locator("[data-custom='ignored area']")

  /**
   * Reads the colors of a square on the screen. It starts at a place on the picture, in the picture's own pixels. The
   * stripes say where the picture is.
   */
  async function readColors(page: Page, stripes: Locator, [left, top]: readonly [number, number], size: number) {
    const box = (await stripes.boundingBox())!
    const scale = box.width / ELEMENT_WIDTH
    const square = { x: box.x + left * scale, y: box.y + (top - TITLE_HEIGHT) * scale, width: size, height: size }
    const { data } = PNG.sync.read(await page.screenshot({ clip: square }))

    return Array.from({ length: data.length / 4 }, (_, pixel) => [...data.subarray(pixel * 4, pixel * 4 + 3)])
  }

  const readColor = async (page: Page, stripes: Locator, left: number, top: number) =>
    (await readColors(page, stripes, [left, top], 1))[0]!

  /**
   * How much of each pixel in the stripes is red, from 0 to 1. The rest of it has to be the page, as it looks beside the
   * stripes. So this fails when anything else shows through.
   */
  async function readRedShares(page: Page, stripes: Locator) {
    const paper = await readColor(page, stripes, ELEMENT_WIDTH + 10, 100)

    return (await readColors(page, stripes, [170, 100], STRIPES_SIZE)).map((color) => {
      const share = (paper[1]! - color[1]!) / (paper[1]! - STRIPE_COLOR[1]!)

      for (const [channel, value] of color.entries()) {
        const expected = paper[channel]! + (STRIPE_COLOR[channel]! - paper[channel]!) * share
        expect(Math.abs(value - expected)).toBeLessThan(3)
      }

      return share
    })
  }

  it("has stripes on an empty area in every view, wherever the element ends", async () => {
    const page = await openRun({ story: office("black", 100) }, { story: office("rgb(0, 0, 200)", 500) })

    for (const [view, count] of [
      ["Side by side", 2],
      ["Slider", 2],
      ["Overlay", 2],
      ["Difference", 1]
    ] as const) {
      await page.getByRole("radio", { name: view }).click()
      await expect.poll(() => stripesOf(page).count()).toBe(count)
      const shares = await readRedShares(page, stripesOf(page).last())

      // Strong lines, and a weaker red between them.
      expect(Math.max(...shares)).toBeGreaterThan(0.7)
      expect(Math.min(...shares)).toBeGreaterThan(0.1)
      expect(Math.min(...shares)).toBeLessThan(0.4)
    }

    // Only the title differs. The page doesn't, although the element made it larger.
    await expect.poll(() => countMarked(page)).toBeGreaterThan(50)
    expect(await countMarked(page, TITLE_HEIGHT)).toBe(0)

    await page.getByRole("radio", { name: "Side by side" }).click()
    await expect.poll(() => stripesOf(page).count()).toBe(2)

    // The picture to compare is as high as the window. Below it, the page goes on in its own color on both sides.
    expect(await readColor(page, stripesOf(page).first(), 210, 450)).toEqual(PAGE_COLOR)
    expect(await readColor(page, stripesOf(page).last(), 210, 450)).toEqual(PAGE_COLOR)
  })

  it("marks what makes the page itself longer, although that is empty and the element comes after it", async () => {
    const page = await openRun({ story: office("black", 100, "", 350) }, { story: office("black", 100, "", 380) })

    await page.getByRole("radio", { name: "Difference" }).click()

    await expect.poll(() => countMarked(page)).toBeGreaterThan(1000)
    expect(await countMarked(page, 350)).toBe(await countMarked(page))
    expect(await countMarked(page, 380)).toBe(0)
  })

  it("shows the element itself beside its accessibility issues, and in the list", async () => {
    const page = await openRun({ story: office("black", 100) }, { story: office("black", 100, "<button></button>") })
    const urlOf = (picture: Locator) => picture.getAttribute("src")
    const shown = stageOf(page).getByRole("img", { name: /after$/ })
    const listed = page.getByRole("listitem").filter({ hasText: "office" }).locator("img")

    expect(await stripesOf(page).count()).toBe(0)
    expect(await urlOf(shown)).toBe(await urlOf(listed))

    await page.getByRole("tab", { name: "Visual" }).click()

    await expect.poll(() => stripesOf(page).count()).toBe(2)
    expect(await urlOf(shown)).not.toBe(await urlOf(listed))
  })
})

/** How many pixels the difference view marks, from a row of the picture on. */
async function countMarked(page: Page, firstRow = 0): Promise<number> {
  return stageOf(page)
    .locator("canvas")
    .evaluate((canvas, top) => {
      if (!(canvas instanceof HTMLCanvasElement)) {
        throw new Error("Expected a canvas")
      }

      const { width, height } = canvas
      const { data } = canvas.getContext("2d")!.getImageData(0, top, width, height - top)
      let count = 0

      for (let index = 0; index < data.length; index += 4) {
        count += data[index] === 216 && data[index + 1] === 0 && data[index + 2] === 132 ? 1 : 0
      }

      return count
    }, firstRow)
}

it("offers nothing to decide in a run whose pull request is closed", async () => {
  const demo = createDemoSource()
  const page = `/runs/${CLOSED_RUN}/button--primary`
  const app = await openApp(page, { source: { ...demo, ...withClosedPullRequest(demo) } })
  await waitForPictures(app.page)

  const names = await app.page.getByRole("main").getByRole("button").allInnerTexts()
  expect(names.filter((name) => /Approve|Reject|Flaky|Submit|reviewers|newest run/i.test(name))).toEqual([])
  await app.page.keyboard.press("a")
  expect(pathOf(app.page)()).toBe(page)
})

describe("a run that a newer one replaced", () => {
  const replacedPage = "/runs/1041b/button--primary"

  it("shows its pictures and comments, without anything to decide, and opens the newest run", async () => {
    const { page } = await openApp(replacedPage)
    await waitForPictures(page)

    const names = await page.getByRole("main").getByRole("button").allInnerTexts()
    expect(names.filter((name) => /Approve|Reject|Flaky|Submit|reviewers/i.test(name))).toEqual([])
    expect(await page.getByRole("progressbar", { name: "Reviewed" }).count()).toBe(0)
    expect(await page.getByRole("button", { name: /Reviewers|reviewers/ }).count()).toBe(0)
    await page.keyboard.press("a")
    expect(pathOf(page)()).toBe(replacedPage)

    await page.getByRole("link", { name: "Open newest run" }).click()
    await expect.poll(pathOf(page)).toMatch(/^\/runs\/1042\//)
    await expect.poll(isShown(page.getByRole("button", { name: "Approve all" }))).toBe(true)
  })

  /** The newer run gets its results in the middle of a test. The list of runs and the run itself can learn that apart. */
  function createSourceWithNewerRun() {
    const demo = createDemoSource()
    const replaced = { inList: false, inRun: false }

    // Until the newer run has results, the older one waits.
    const waiting = { outcome: "review", replacedBy: null } as const

    const source: ReviewSource = {
      ...demo,
      listRuns: async () => {
        const runs = await demo.listRuns()
        const older = runs.filter(({ id }) => id !== "1042")

        return replaced.inList
          ? runs
          : older.map((run) => (run.id === "1041b" ? { ...run, outcome: waiting.outcome } : run))
      },
      loadRun: async (id) => {
        const run = await demo.loadRun(id)

        return run && id === "1041b" && !replaced.inRun ? { ...run, ...waiting } : run
      }
    }

    return { source, replaced }
  }

  const readDrafts = (page: Page) =>
    page.evaluate(() => JSON.parse(localStorage.getItem("refracto-drafts") ?? "{}").state.drafts)

  const oneApproval = { "button--primary": { "light-d": "approved" } }

  it("leaves decisions that weren’t sent to the newest run, where the pictures are the same", async () => {
    const { source, replaced } = createSourceWithNewerRun()
    const { page, goTo } = await openApp(replacedPage, { source })
    await waitForPictures(page)
    await approveOf(page).click()
    await expect.poll(progressOf(page)).toMatch(/^1 of /)

    Object.assign(replaced, { inList: true, inRun: true })
    await goTo("/runs/1042")
    await expect.poll(progressOf(page)).toBe("20 of 46 reviewed")

    const drafts = await readDrafts(page)
    expect(Object.keys(drafts)).toEqual(["1042"])
    expect(drafts["1042"].verdicts).toEqual(oneApproval)
  })

  it("keeps those decisions when the list of runs knows about the newest run first", async () => {
    const { source, replaced } = createSourceWithNewerRun()
    const { page, goTo } = await openApp(replacedPage, { source })
    await waitForPictures(page)
    await approveOf(page).click()
    await expect.poll(progressOf(page)).toMatch(/^1 of /)

    replaced.inList = true
    await goTo(replacedPage)
    await waitForPictures(page)
    await expect.poll(progressOf(page)).toMatch(/^1 of /)
    expect(await readDrafts(page)).toMatchObject({ "1041b": { verdicts: oneApproval } })

    replaced.inRun = true
    await goTo("/runs/1042")
    await expect.poll(progressOf(page)).toBe("20 of 46 reviewed")
    expect(await readDrafts(page)).toMatchObject({ "1042": { verdicts: oneApproval } })
  })

  it("doesn’t move those decisions to a run of a few named stories, which replaces nothing", async () => {
    const { source, replaced } = createSourceWithNewerRun()

    const loadRun: ReviewSource["loadRun"] = async (id) => {
      const run = await source.loadRun(id === "named" ? "1042" : id)

      return run && id === "named" ? { ...run, id } : run
    }

    const { page, goTo } = await openApp(replacedPage, { source: { ...source, loadRun, ...demoRunParts(loadRun) } })
    await waitForPictures(page)
    await approveOf(page).click()
    await expect.poll(progressOf(page)).toMatch(/^1 of /)

    Object.assign(replaced, { inList: true, inRun: true })
    await goTo("/runs/named")
    await expect.poll(progressOf(page)).toBe("19 of 46 reviewed")
    expect(await readDrafts(page)).toMatchObject({ "1041b": { verdicts: oneApproval } })

    await goTo("/runs/1042")
    await expect.poll(progressOf(page)).toBe("20 of 46 reviewed")
  })

  it("says so when a review comes too late, and keeps its decisions", async () => {
    const demo = createDemoSource()
    let isReplaced = false

    const change = <Run extends RunSummary | RunDetails>(run: Run): Run =>
      isReplaced && run.id === "1041" ? { ...run, outcome: "replaced", replacedBy: "1042" } : run

    const { page } = await openApp("/runs/1041", {
      source: {
        listRuns: async () => (await demo.listRuns()).map(change),
        loadRun: async (id) => {
          const run = await demo.loadRun(id)

          return run && change(run)
        },
        submitReview: async () => {
          isReplaced = true
          throw new ReplacedRunError("Use new avatars everywhere")
        }
      }
    })

    await approveAll(page)
    const { "1041": draft } = await readDrafts(page)
    await page.getByRole("button", { name: "Approve run" }).click()

    await page.locator(".fui-Toast").getByText("A newer run replaced this one: “Use new avatars everywhere”").waitFor()
    await expect.poll(isShown(page.getByRole("link", { name: "Open newest run" }))).toBe(true)
    await expect.poll(() => page.getByRole("dialog").count()).toBe(0)
    expect(await readDrafts(page)).toEqual({ "1041": draft })
  })
})
