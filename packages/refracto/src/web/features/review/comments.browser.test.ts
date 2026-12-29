import { randomFillSync } from "node:crypto"
import { delay } from "es-toolkit"
import type { Page } from "playwright"
import { PNG } from "pngjs"
import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { ReviewRefusedError } from "../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { clickAt } from "../../testing/clickAt.ts"
import { isShown, prepareApp } from "../../testing/prepareApp.ts"
import { failsToAnswer } from "../../testing/sources.ts"

const openApp = prepareApp()
const ON_A_CHECKBOX = "/runs/1042/checkbox--checked"

const PICTURE_DATA = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
const TINY_PICTURE = `data:image/png;base64,${PICTURE_DATA}`
const A_PICTURE = { name: "dot.png", mimeType: "image/png", buffer: Buffer.from(PICTURE_DATA, "base64") }

/** A picture that hardly gets smaller when the app compresses it, like a photo or a page full of text. */
function createLargePicture() {
  const image = new PNG({ width: 1000, height: 800 })
  randomFillSync(image.data)

  return { name: "photo.png", mimeType: "image/png", buffer: PNG.sync.write(image) }
}

const conversationOf = (page: Page) => page.getByRole("complementary", { name: "Conversation" })
const boxOf = (page: Page) => page.getByRole("textbox", { name: "Comment", exact: true })

async function findConversation(source: ReviewSource, text: string) {
  const conversations = await source.listConversations("1042")

  return conversations.find(({ messages }) => messages.some((message) => message.text.includes(text)))
}

/** Takes a moment to find the names that start with a text. */
function withSlowNames(text: string): Partial<ReviewSource> {
  const demo = createDemoSource()

  return {
    async findPeople(query) {
      if (query.startsWith(text)) {
        await delay(1500)
      }

      return demo.findPeople(query)
    }
  }
}

/** The comment tool, while the next click on the picture places a comment. */
const placingOf = (page: Page) => page.getByRole("button", { name: "Comment on the picture (C)", pressed: true })

/** Clicks the part of the picture that shows, at this share of its width and height. */
async function pointAt(page: Page, x: number, y: number) {
  await page.getByRole("img", { name: /, after$/ }).waitFor()
  await page.keyboard.press("c")
  await placingOf(page).waitFor()
  const picture = await page.getByRole("region", { name: "Comparison" }).getByRole("presentation").last().boundingBox()
  await page.mouse.click(picture!.x + picture!.width * x, picture!.y + picture!.height * y)
  await boxOf(page).waitFor()
}

/** Keeps the page from getting to its next frame, like a busy computer. Returns a way to let it go on. */
async function holdFrames(page: Page) {
  const frames = await page.evaluateHandle(() => {
    const original = window.requestAnimationFrame
    const held: FrameRequestCallback[] = []
    window.requestAnimationFrame = (callback) => held.push(callback)

    return {
      release(this: void) {
        window.requestAnimationFrame = original
        held.forEach((callback) => callback(performance.now()))
      }
    }
  })

  return () => frames.evaluate(({ release }) => release())
}

describe("commenting on a picture", () => {
  it("keeps the part, the words, and the people in them", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX)
    await pointAt(page, 0.55, 0.36)

    await boxOf(page).pressSequentially("Is this bigger on purpose, @dais")
    await page.getByRole("option", { name: /Daisy Phillips/ }).waitFor()
    await page.keyboard.press("Enter")
    await page.keyboard.press("Enter")

    await expect
      .poll(() => findConversation(source, "bigger on purpose"))
      .toMatchObject({
        place: { changeId: "checkbox--checked", part: "Email me a copy" },
        messages: [{ text: "Is this bigger on purpose, @Daisy Phillips", mentions: [{ id: "daisy" }] }]
      })
    await expect.poll(isShown(page.getByText("Comment added"))).toBe(true)
  })

  it.each([true, false])("only promises an email when one goes out (%s)", async (isEmailed) => {
    const { page } = await openApp(ON_A_CHECKBOX, {
      source: { startConversation: async () => ({ conversationId: "new", isEmailed }) }
    })

    await pointAt(page, 0.55, 0.36)
    await boxOf(page).pressSequentially("Too big, @dais")
    await page.getByRole("option", { name: /Daisy Phillips/ }).click()
    await boxOf(page).press("Enter")

    await page.getByText("Comment added").first().waitFor()
    expect((await page.getByText("Daisy gets this by email").count()) > 0).toBe(isEmailed)
  })

  it("mentions the right person when someone types faster than names arrive", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX, { source: withSlowNames("dais") })
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).pressSequentially("Too small, @")
    await page.getByRole("option", { name: /Kat Larsson/ }).waitFor()

    await boxOf(page).pressSequentially("dais")
    await page.keyboard.press("Enter")
    await page.keyboard.press("Enter")

    await expect
      .poll(() => findConversation(source, "Too small"))
      .toMatchObject({ messages: [{ text: "Too small, @Daisy Phillips", mentions: [{ id: "daisy" }] }] })
  })

  it("never points a screen reader at someone who isn’t in the list anymore", async () => {
    const { page } = await openApp(ON_A_CHECKBOX)
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).pressSequentially("@")
    await page.getByRole("option", { name: /Kat Larsson/ }).waitFor()
    await boxOf(page).pressSequentially("dais")
    const daisy = page.getByRole("option", { name: /Daisy Phillips/ })
    await expect.poll(() => page.getByRole("option").count()).toBe(1)

    expect(await page.getByRole("listbox").getAttribute("aria-activedescendant")).toBeNull()
    expect(await boxOf(page).getAttribute("aria-activedescendant")).toBe(await daisy.getAttribute("id"))
  })

  it("mentions the second of two people with the same name after the first was taken out", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX)
    await pointAt(page, 0.55, 0.36)

    const pick = async (job: RegExp) => {
      await boxOf(page).pressSequentially("@daniel r")
      await page.getByRole("option", { name: job }).click()
    }

    await pick(/Marketing manager/)
    await expect.poll(() => boxOf(page).inputValue()).toBe("@Daniel Rivera ")
    await boxOf(page).press("ControlOrMeta+a")
    await boxOf(page).press("Backspace")
    await pick(/Engineer/)
    await expect.poll(() => boxOf(page).inputValue()).toBe("@Daniel Rivera ")
    await boxOf(page).pressSequentially("is this yours?")
    await page.keyboard.press("Enter")

    await expect
      .poll(() => findConversation(source, "is this yours?"))
      .toMatchObject({ messages: [{ mentions: [{ id: "daniel" }] }] })
  })

  it("keeps the words in order when someone types before the page catches up with the picked name", async () => {
    const { page } = await openApp(ON_A_CHECKBOX)
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).pressSequentially("@dais")
    await page.getByRole("option", { name: /Daisy Phillips/ }).waitFor()

    const releaseFrames = await holdFrames(page)
    await page.keyboard.press("Enter")
    await page.keyboard.type("is this ")
    await releaseFrames()
    await page.keyboard.type("yours?")

    expect(await boxOf(page).inputValue()).toBe("@Daisy Phillips is this yours?")
  })

  it("goes on after an emoji in the middle of the text", async () => {
    const { page } = await openApp(ON_A_CHECKBOX)
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).pressSequentially("Nice!")
    await boxOf(page).press("ArrowLeft")

    await page.getByRole("button", { name: "Add an emoji" }).click()
    await page.getByRole("button", { name: "All emoji" }).click()
    await page.getByRole("searchbox", { name: "Find an emoji" }).fill("heart")
    await page.keyboard.press("Enter")
    await page.keyboard.type(" work")

    expect(await boxOf(page).inputValue()).toBe("Nice ❤️ work!")
  })

  it("doesn’t send a comment while the names for it are on their way", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX, { source: withSlowNames("") })
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).pressSequentially("Too small, @dais")
    await page.keyboard.press("Enter")
    await page.getByRole("option", { name: /Daisy Phillips/ }).waitFor()

    expect(await findConversation(source, "Too small")).toBeUndefined()
  })

  it("works without a mouse", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX)
    await page.getByRole("img", { name: /, after$/ }).waitFor()

    await page.keyboard.press("c")
    await placingOf(page).waitFor()
    await page.keyboard.press("Enter")
    await boxOf(page).fill("The gap looks uneven")
    await page.keyboard.press("Enter")

    await expect.poll(() => findConversation(source, "uneven")).toMatchObject({ place: { x: 0.5, y: 0.5 } })
  })

  it("keeps the decisions in place, and stops when someone presses Escape", async () => {
    const { page } = await openApp(ON_A_CHECKBOX)
    await page.getByRole("img", { name: /, after$/ }).waitFor()

    await page.keyboard.press("c")
    await placingOf(page).waitFor()
    expect(await isShown(page.getByRole("button", { name: "Approve", exact: true }))()).toBe(true)
    await page.keyboard.press("Escape")

    await expect.poll(() => placingOf(page).count()).toBe(0)
  })

  it("keeps what someone types while it reads a picture, and sends both", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX)
    await page.addScriptTag({
      content: `
        const read = window.createImageBitmap.bind(window)
        const isReleased = new Promise((resolve) => (window.releasePicture = resolve))
        window.createImageBitmap = async (file) => (await isReleased, read(file))
      `
    })
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).fill("Compare this")
    await page.getByLabel("Pictures to add").setInputFiles(A_PICTURE)

    await boxOf(page).fill("Compare this with the old one")
    expect(await page.getByRole("button", { name: "Send (Enter)" }).getAttribute("aria-disabled")).toBe("true")
    await page.evaluate("window.releasePicture()")
    await page.getByRole("button", { name: /^Remove/ }).waitFor()
    await boxOf(page).press("Enter")

    await expect
      .poll(() => findConversation(source, "Compare this"))
      .toMatchObject({ messages: [{ text: "Compare this with the old one", pictures: [{ width: 1 }] }] })
  })

  it("takes as many large pictures as fit, says so, and sends them", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX)
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).fill("All of these are off")

    await page.getByLabel("Pictures to add").setInputFiles(Array.from({ length: 7 }, createLargePicture))
    await page.getByText("Only 6 pictures fit in a comment", { exact: true }).waitFor()
    expect(await page.getByRole("img", { name: "Added by you" }).count()).toBe(6)
    const add = page.getByRole("button", { name: "No room for more pictures" })
    expect(await add.getAttribute("aria-disabled")).toBe("true")
    await boxOf(page).press("Enter")

    await expect
      .poll(async () => (await findConversation(source, "All of these"))?.messages[0]?.pictures.length)
      .toBe(6)
  })

  it("invites only the people who are still in the comment when it is sent", async () => {
    const invite = vi.fn<ReviewSource["invite"]>().mockResolvedValue()
    const { page, source } = await openApp(ON_A_CHECKBOX, { source: { invite } })
    await pointAt(page, 0.55, 0.36)
    const inviteButton = page.getByRole("button", { name: "Invite", exact: true })
    await boxOf(page).pressSequentially("@isaac")
    await page.getByRole("option", { name: /Isaac Fielder/ }).click()
    await inviteButton.click()
    await page.getByText("Isaac gets an invite.").waitFor()

    await boxOf(page).fill("Never mind, @daniel")
    await page.getByRole("option", { name: /Marketing manager/ }).click()
    await inviteButton.click()
    await boxOf(page).press("Enter")

    await expect.poll(() => findConversation(source, "Never mind")).toBeTruthy()
    await expect.poll(() => invite.mock.calls).toEqual([["daniel.rivera2@contoso.com"]])
  })

  it("invites everyone with one press, and nobody after that was undone", async () => {
    const invite = vi.fn<ReviewSource["invite"]>().mockResolvedValue()
    const { page, source } = await openApp(ON_A_CHECKBOX, { source: { invite } })
    await pointAt(page, 0.55, 0.36)

    const mentionBoth = async () => {
      await boxOf(page).pressSequentially("@isaac")
      await page.getByRole("option", { name: /Isaac Fielder/ }).click()
      await boxOf(page).pressSequentially("and @daniel")
      await page.getByRole("option", { name: /Marketing manager/ }).click()
      await page.getByText("Isaac and Daniel can’t open this project.").waitFor()
    }

    await mentionBoth()

    await page.getByRole("button", { name: "Invite", exact: true }).click()
    await page.getByText("Isaac and Daniel get an invite.").waitFor()
    await page.getByRole("button", { name: "Undo", exact: true }).click()
    await boxOf(page).press("Enter")
    await expect.poll(() => findConversation(source, "@Isaac Fielder and @Daniel Rivera")).toBeTruthy()
    expect(invite).not.toHaveBeenCalled()

    await pointAt(page, 0.55, 0.36)
    await mentionBoth()
    await page.getByRole("button", { name: "Invite", exact: true }).click()
    await boxOf(page).press("Enter")
    await expect
      .poll(() => invite.mock.calls.flat())
      .toEqual(["isaac.fielder@contoso.com", "daniel.rivera2@contoso.com"])
  })

  it("keeps the words when they can’t be sent, and sends them on the next try", async () => {
    const { page, source } = await openApp(ON_A_CHECKBOX)
    await page.route("**/conversations", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback()
    )
    await pointAt(page, 0.55, 0.36)

    await boxOf(page).fill("Is the text bigger on purpose?")
    await page.keyboard.press("Enter")
    await page.getByText("Not sent. Your words are still here.").waitFor()
    expect(await boxOf(page).inputValue()).toBe("Is the text bigger on purpose?")

    await page.unroute("**/conversations")
    await page.getByRole("button", { name: "Try again" }).click()
    await expect.poll(() => findConversation(source, "bigger on purpose")).toBeTruthy()
  })
})

describe("a conversation", () => {
  it("opens from its link, and takes an answer and a reaction", async () => {
    const { page, source } = await openApp("/runs/1042/button--primary?comment=t2")
    const conversation = conversationOf(page)

    await conversation.getByRole("textbox", { name: "Reply" }).fill("Thanks, that helps")
    await page.keyboard.press("Enter")
    await expect.poll(isShown(conversation.getByText("Thanks, that helps"))).toBe(true)

    await conversation.getByRole("button", { name: "Add a reaction" }).first().click()
    await page.getByRole("button", { name: "Thumbs up" }).last().click()

    await expect
      .poll(async () => (await findConversation(source, "Corners match"))?.messages[0]?.reactions)
      .toContainEqual(expect.objectContaining({ emoji: "👍" }))
  })

  it("opens in the panel, whether someone presses its pin, picks it from the list, or follows its link", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    const words = conversationOf(page).getByText("Corners match the new spec now.")
    const pin = page.getByRole("button", { name: /^Comment from .* on Submit form button/ })
    const close = page.getByRole("button", { name: "Close comments" })

    await pin.click()
    await expect.poll(isShown(words)).toBe(true)
    expect(await page.getByRole("dialog").count()).toBe(0)
    expect(await pin.getAttribute("aria-current")).toBe("true")
    const link = page.url()
    await close.click()
    await expect.poll(() => conversationOf(page).count()).toBe(0)

    await page.getByRole("button", { name: "Comments, 5 open" }).click()
    await clickAt(page.getByRole("complementary", { name: "Comments" }).getByText("Corners match the new spec now."))
    await expect.poll(isShown(words)).toBe(true)
    await close.click()

    await page.goto(link)
    await expect.poll(isShown(words)).toBe(true)
  })

  it("opens someone’s card, and keeps it open after a click on their name", async () => {
    const { page } = await openApp("/runs/1042/dropdown--open?comment=t3")
    const card = page.getByRole("group", { name: "Mona Kane" })
    const name = page.getByRole("button", { name: "@Mona Kane" }).first()

    await name.hover()
    await card.waitFor()
    await name.click()
    await card.getByText("Owns").waitFor()

    await page.keyboard.press("Escape")
    await expect.poll(() => card.count()).toBe(0)
  })

  it("takes the whole width of a phone, and gives the picture back", async () => {
    const { page } = await openApp("/runs/1042/button--primary?comment=t2", { width: 390 })
    const conversation = page.getByRole("complementary", { name: "Conversation" })
    await expect.poll(async () => (await conversation.boundingBox())?.width).toBe(390)

    await conversation.getByRole("button", { name: "Close comments" }).click()

    await expect.poll(() => conversation.count()).toBe(0)
    await expect.poll(isShown(page.getByRole("button", { name: "Approve", exact: true }))).toBe(true)
  })

  it("holds back the approval of its story until someone resolves it", async () => {
    const { page, source } = await openApp("/runs/1042/dropdown--open?comment=t3")
    const conversation = conversationOf(page)
    const approve = page.getByRole("button", { name: "Approve", exact: true })
    await conversation.waitFor()
    await expect.poll(() => approve.getAttribute("aria-disabled")).toBe("true")

    await conversation.getByRole("button", { name: "Resolve" }).click()

    await expect.poll(() => approve.getAttribute("aria-disabled")).not.toBe("true")
    await expect
      .poll(() => findConversation(source, "Combobox and Select"))
      .toMatchObject({ resolved: { by: { id: "ada" } } })
  })

  it("says why someone can’t resolve or block, and doesn’t offer to try again", async () => {
    const refuse = () => Promise.reject(new ReviewRefusedError("viewer", "Only a reviewer can do this."))

    const { page } = await openApp("/runs/1042/button--primary?comment=t2", {
      source: { updateConversation: refuse, startConversation: refuse }
    })

    const reason = page.getByText("Only a reviewer can do this.").first()
    await conversationOf(page).getByRole("button", { name: "Resolve" }).click()
    await reason.waitFor()
    expect(await page.getByRole("button", { name: "Try again" }).count()).toBe(0)

    await page.goto(new URL(ON_A_CHECKBOX, page.url()).href)
    await pointAt(page, 0.55, 0.36)
    await boxOf(page).fill("Too big")
    await boxOf(page).press("Enter")
    await reason.waitFor()
    expect(await boxOf(page).inputValue()).toBe("Too big")
    expect(await page.getByRole("button", { name: "Try again" }).count()).toBe(0)
  })

  it("lets people take the words out of a comment that has a picture", async () => {
    const source = createDemoSource()
    const picture = { url: TINY_PICTURE, width: 1, height: 1, scale: 1, background: "#fff" }

    const { conversationId } = await source.startConversation("1041", {
      place: null,
      isBlocking: false,
      message: { text: "Like this", mentions: [], pictures: [picture] }
    })

    const { page } = await openApp("/runs/1041?comments=open", { source })
    await clickAt(page.getByText("Like this"))

    await page.getByRole("button", { name: "More for your comment" }).click()
    await page.getByRole("menuitem", { name: "Edit" }).click()
    await page.getByRole("textbox", { name: "Edit your comment" }).fill("")
    await page.getByRole("button", { name: "Save" }).click()

    await expect
      .poll(async () => (await source.listConversations("1041")).find(({ id }) => id === conversationId))
      .toMatchObject({ messages: [{ text: "", isEdited: true, pictures: [picture] }] })
  })

  it("doesn’t save a comment that has neither words nor a picture", async () => {
    const { page } = await openApp("/runs/1042/button--primary?comment=t2")
    const conversation = conversationOf(page)
    await conversation.getByRole("button", { name: "More for your comment" }).click()
    await page.getByRole("menuitem", { name: "Edit" }).click()
    await conversation.getByRole("textbox", { name: "Edit your comment" }).fill("")

    const save = conversation.getByRole("button", { name: "Save" })
    await expect.poll(() => save.isDisabled()).toBe(true)
  })

  it("lets people change and delete only their own words", async () => {
    const { page, source } = await openApp("/runs/1042/button--primary?comment=t2")
    const conversation = conversationOf(page)
    const more = conversation.getByRole("button", { name: "More for your comment" })
    await conversation.waitFor()
    expect(await more.count()).toBe(1)

    await more.click()
    await page.getByRole("menuitem", { name: "Edit" }).click()
    await conversation.getByRole("textbox").first().fill("Do all sizes change?")
    await conversation.getByRole("button", { name: "Save" }).click()

    await expect
      .poll(() => findConversation(source, "Do all sizes change?"))
      .toMatchObject({
        messages: [{}, { isEdited: true }, {}]
      })
  })
})

describe("the comments beside a run", () => {
  it("lists what is open, and goes to the picture that a conversation is about", async () => {
    const { page } = await openApp("/runs/1042")

    await page.getByRole("button", { name: "Comments, 5 open" }).click()
    await clickAt(page.getByRole("complementary", { name: "Comments" }).getByText("Corners match the new spec now."))

    await expect.poll(() => new URL(page.url()).pathname).toBe("/runs/1042/button--primary")
    await expect
      .poll(isShown(page.getByRole("complementary", { name: "Conversation" }).getByText("Submit form button")))
      .toBe(true)
  })

  it.each([1440, 390])("keeps the place of someone who uses the keyboard, %i pixels wide", async (width) => {
    const { page } = await openApp("/runs/1042", { width })
    const findFocused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label"))
    await page.getByRole("button", { name: "Comments, 5 open" }).press("Enter")

    const row = page.getByRole("listitem").filter({ hasText: "Corners match the new spec now." })
    await row.getByRole("link").press("Enter")
    await expect.poll(findFocused).toBe("Conversation")

    await page.getByRole("button", { name: "All comments" }).press("Enter")
    await expect.poll(findFocused).toBe("Comments")

    await page.getByRole("button", { name: "Close comments" }).press("Enter")
    await expect.poll(findFocused).toBe("Comments, 5 open")
  })

  describe("the button at the top of the panel", () => {
    const sideOf = (page: Page) => page.getByRole("complementary")
    const toggleOf = (page: Page) => page.getByRole("button", { name: /\(I\)$/ })

    it.each([
      ["a click", (page: Page) => toggleOf(page).click()],
      ["the I key", (page: Page) => page.keyboard.press("i")]
    ])("hides the comments with %s, and then shows the details", async (_, toggle) => {
      const { page } = await openApp("/runs/1042/button--primary?comments=open")
      await page.getByRole("complementary", { name: "Comments" }).waitFor()
      await page.getByRole("img", { name: /, after$/ }).waitFor()

      await toggle(page)
      await expect.poll(() => sideOf(page).count()).toBe(0)
      await expect.poll(() => toggleOf(page).getAttribute("aria-label")).toBe("Show details (I)")

      await toggle(page)
      await expect.poll(isShown(page.getByRole("complementary", { name: "Details" }))).toBe(true)
      expect(await sideOf(page).count()).toBe(1)
      expect(await toggleOf(page).getAttribute("aria-label")).toBe("Hide panel (I)")
    })

    it("says that it hides the panel while the comments are open", async () => {
      const { page } = await openApp("/runs/1042/button--primary?comments=open")
      await page.getByRole("complementary", { name: "Comments" }).waitFor()

      expect(await toggleOf(page).getAttribute("aria-label")).toBe("Hide panel (I)")
    })

    it("gives the details back when someone closes the comments themselves", async () => {
      const { page } = await openApp("/runs/1042/button--primary?comments=open")

      await page.getByRole("button", { name: "Close comments" }).click()

      await expect.poll(isShown(page.getByRole("complementary", { name: "Details" }))).toBe(true)
    })
  })

  it("says when they don’t load, and tries again", async () => {
    let isBroken = true

    const { page } = await openApp("/runs/1041?comments=open", {
      source: { listConversations: () => (isBroken ? failsToAnswer() : Promise.resolve([])) }
    })

    await page.getByText("Comments didn’t load").waitFor()

    isBroken = false
    await page.getByRole("button", { name: "Try again" }).click()
    await expect.poll(isShown(page.getByText("No comments yet"))).toBe(true)
  })
})

describe("reviewers", () => {
  it("asks someone else, and lets the run wait for them", async () => {
    const { page, source } = await openApp("/runs/1042")

    const findDaniela = async () => {
      const run = await source.loadRun("1042")

      return run?.reviewers.find(({ person }) => person.name === "Daniela Mandera")
    }

    await page.getByRole("button", { name: /^Reviewers/ }).click()
    await page.getByRole("button", { name: "Add a reviewer" }).click()
    await page.getByRole("combobox", { name: "Add a reviewer" }).pressSequentially("daniela")
    await page.getByRole("option", { name: /Daniela Mandera/ }).click()
    await expect.poll(findDaniela).toMatchObject({ state: "waiting", isOptional: true })

    await page.getByRole("button", { name: "More for Daniela Mandera" }).click()
    await page.getByRole("menuitem", { name: "Make required" }).click()
    await expect.poll(findDaniela).toMatchObject({ isOptional: false })
  })

  it("decides the run when the last one it waits for becomes optional", async () => {
    const source = createDemoSource()
    await source.setReviewers("1041", { personIds: ["daisy"], isOptional: false })
    await source.submitReview("1041", { verdicts: {}, acceptedIssues: {}, note: "" })
    const { page } = await openApp("/runs/1041", { source })

    await page.getByRole("button", { name: /^Reviewers/ }).click()
    await page.getByRole("button", { name: "More for Daisy Phillips" }).click()
    await page.getByRole("menuitem", { name: "Make optional" }).click()

    await expect.poll(async () => (await source.loadRun("1041"))?.outcome).toBe("approved")
    await expect.poll(isShown(page.getByText("Approved", { exact: true }).first())).toBe(true)
  })
})
