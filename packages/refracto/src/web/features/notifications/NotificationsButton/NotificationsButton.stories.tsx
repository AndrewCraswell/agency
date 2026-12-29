import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen, within } from "storybook/test"
import { notImplemented } from "../../../../review/notImplemented.ts"
import { AppFrame } from "../../../app/AppFrame/AppFrame.tsx"
import {
  failsToAnswer,
  neverAnswers,
  withDeletedComment,
  withLongNotices,
  withNothingUnread,
  withoutOlderNotices,
  type SourceChange
} from "../../../testing/sources.ts"

const meta = {
  title: "App/Notifications",
  component: AppFrame,
  parameters: { url: "/library" }
} satisfies Meta<typeof AppFrame>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

const findList = async () => within(await screen.findByRole("dialog", { name: "Notifications" }))

const open: Play = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: /^Notifications/ }))
  await findList()
}

/** Opens the list, and waits until this shows. */
const openUntil =
  (text: string): Play =>
  async (context) => {
    await open(context)
    await (await findList()).findAllByText(text)
  }

/** Goes to the end of the first page. */
const openTheEnd: Play = async (context) => {
  await open(context)
  const more = await (await findList()).findByRole("button", { name: "Load more" })
  more.scrollIntoView()
}

const openMore =
  (text: string): Play =>
  async (context) => {
    await openTheEnd(context)
    const list = await findList()
    await context.userEvent.click(list.getByRole("button", { name: "Load more" }))
    const shown = await list.findByText(text)
    shown.scrollIntoView()
  }

const withCount =
  (count: number): SourceChange =>
  () => ({ countUnreadNotices: async () => count })

const EVENT = "Kat Larsson mentioned you"

export const Open: Story = { play: openUntil(EVENT) }

export const Dark: Story = { globals: { theme: "dark" }, play: openUntil(EVENT) }

export const EverythingRead: Story = { parameters: { source: withNothingUnread }, play: openUntil(EVENT) }

export const DeletedComment: Story = {
  parameters: { source: withDeletedComment },
  play: openUntil("This comment was deleted")
}

export const LongTexts: Story = { parameters: { source: withLongNotices }, play: openUntil(EVENT) }

export const ButtonToMarkOne: Story = {
  play: async (context) => {
    await openUntil(EVENT)(context)
    const [first] = await (await findList()).findAllByRole("button", { name: "Mark as read" })
    // The keyboard shows the same as the pointer, and a picture has no pointer.
    await context.userEvent.tab()

    while (document.activeElement !== first) {
      await context.userEvent.tab()
    }
  }
}

export const MoreToLoad: Story = { parameters: { isCrowded: true }, play: openTheEnd }

export const LoadingMore: Story = {
  parameters: { isCrowded: true, source: withoutOlderNotices(neverAnswers) },
  play: openMore("Loading")
}

export const MoreUnavailable: Story = {
  parameters: { isCrowded: true, source: withoutOlderNotices(failsToAnswer) },
  play: openMore("Older notifications didn’t load")
}

export const Empty: Story = {
  parameters: {
    source: () => ({ listNotices: async () => ({ notices: [], next: null }), countUnreadNotices: async () => 0 })
  },
  play: openUntil("You’re all caught up")
}

export const Loading: Story = { parameters: { source: () => ({ listNotices: neverAnswers }) }, play: open }

export const Unavailable: Story = {
  parameters: { source: () => ({ listNotices: failsToAnswer }) },
  play: openUntil("Your notifications didn’t load")
}

export const NothingNew: Story = { parameters: { source: withCount(0) } }

export const MoreThan99New: Story = { parameters: { source: withCount(128) } }

/** A server without a messenger. */
export const NotSetUp: Story = {
  parameters: { source: () => ({ countUnreadNotices: async () => notImplemented("notifications") }) }
}
