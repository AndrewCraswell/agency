import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, type userEvent, type within } from "storybook/test"
import { sampleConversation, sampleIgnoringShot, sampleShot } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { Stage } from "./Stage.tsx"

const button = sampleShot("button--primary")
const table = sampleShot("table--default")
const card = { ...sampleIgnoringShot(), ...sampleIgnoringShot().compared }
const LONGER_PAGE = { width: 308, height: 384 }

/** The same card on a dark page. Its title is white in both pictures, so only the line below it differs. */
const darkCard = {
  ...card,
  areas: card.areas.slice(1),
  after: { ...card.after!, url: "/pictures/card-elevated--dark-d--compared.png", background: "#292929" },
  before: { ...card.before!, url: "/pictures/card-elevated--color--dark-d--compared.png", background: "#292929" }
}

const conversation = sampleConversation("t2")

const comments = {
  list: [],
  parts: button.parts,
  writer: "Amir Khan",
  openId: null,
  isMoving: false,
  onOpen: fn(),
  onMove: fn(),
  renderNew: () => null
}

/** Conversations in several places, and two of them in the same one. */
const conversations = [
  [0.2, 0.3],
  [0.7, 0.3],
  [0.72, 0.32],
  [0.95, 0.8]
].map(([x = 0, y = 0], index) => ({
  ...conversation,
  id: `c${index}`,
  isBlocking: index === 0,
  isUnread: index === 3,
  place: { ...conversation.place!, x, y }
}))

/** Points at the corner of the button, which is rounder than before. */
async function pointAtCorner(
  canvas: Pick<ReturnType<typeof within>, "findByRole">,
  user: Pick<ReturnType<typeof userEvent.setup>, "pointer">
) {
  const picture = await canvas.findByRole("img", { name: "Button primary, after" })
  const { left, top, width, height } = picture.getBoundingClientRect()
  const coords = { clientX: left + width * CORNER.x, clientY: top + height * CORNER.y }
  await user.pointer({ target: document.elementFromPoint(coords.clientX, coords.clientY) ?? picture, coords })
}

const CORNER = { x: 0.8, y: 0.35 }

const meta = {
  title: "Shared/Stage",
  component: Stage,
  args: {
    pictures: button,
    label: "Button primary",
    view: "side",
    outlinesChanges: true,
    onOutlineChanges: fn(),
    comments
  },
  decorators: [withSpace({ display: "flex", height: 640, width: "100%" })]
} satisfies Meta<typeof Stage>

export default meta

type Story = StoryObj<typeof meta>

export const SideBySide: Story = {}

export const WidePicture: Story = { args: { pictures: table, label: "Table default" } }

export const Slider: Story = { args: { view: "slider" } }

export const Overlay: Story = { args: { view: "overlay" } }

export const Difference: Story = { args: { view: "difference" } }

export const IgnoredElement: Story = { args: { pictures: card, label: "Card elevated" } }

export const IgnoredElementInSlider: Story = {
  args: { pictures: darkCard, label: "Card elevated", view: "slider" }
}

export const IgnoredElementInOverlay: Story = {
  args: { pictures: card, label: "Card elevated", view: "overlay" }
}

export const IgnoredElementInDifference: Story = {
  args: { pictures: darkCard, label: "Card elevated", view: "difference" }
}

/** A list that got longer, so the page did too. Without the list, the picture is as large as the window. */
export const IgnoredElementBelowThePicture: Story = {
  args: {
    pictures: {
      ...darkCard,
      after: { ...darkCard.after, ignored: [[24, 204, 260, 180]], page: LONGER_PAGE },
      before: { ...darkCard.before, ignored: [[24, 204, 260, 90]], page: LONGER_PAGE }
    },
    label: "Card elevated"
  }
}

export const NothingToCompareWith: Story = { args: { pictures: { ...button, before: null, areas: [] } } }

export const ApprovedPictureMissing: Story = {
  args: { pictures: { ...button, before: null, isBeforeMissing: true, areas: [] } }
}

export const NoPicture: Story = { args: { pictures: { before: null, after: null, areas: [] } } }

export const PictureMissing: Story = {
  args: { pictures: { ...button, after: { ...button.after!, url: "/pictures/missing.png" } } }
}

export const Loading: Story = { args: { isLoading: true } }

export const Comments: Story = { args: { comments: { ...comments, list: conversations } } }

export const PointingAtAPart: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Comment on the picture (C)" }))
    await canvas.findByRole("button", { name: "Comment on the picture (C)", pressed: true })
    await pointAtCorner(canvas, userEvent)
  }
}

export const MovingAComment: Story = {
  args: { comments: { ...comments, list: conversations, openId: "c1", isMoving: true } }
}

export const Magnifying: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Magnifier (M)" }))
    await pointAtCorner(canvas, userEvent)
  }
}
