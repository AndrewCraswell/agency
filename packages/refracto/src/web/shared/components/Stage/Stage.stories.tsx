import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, screen } from "storybook/test"
import { sampleShot } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { Stage } from "./Stage.tsx"

const button = sampleShot("button--primary")
const table = sampleShot("table--default")

const meta = {
  title: "Shared/Stage",
  component: Stage,
  args: {
    pictures: button,
    label: "Button primary",
    view: "side",
    outlinesChanges: true,
    onOutlineChanges: fn(),
    comments: { list: [], onAdd: async () => true, onResolve: fn() },
    onIgnoreArea: fn()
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

export const Blink: Story = { args: { view: "blink" } }

export const NothingToCompareWith: Story = { args: { pictures: { ...button, before: null, areas: [] } } }

export const ApprovedPictureMissing: Story = {
  args: { pictures: { ...button, before: null, isBeforeMissing: true, areas: [] } }
}

export const NoPicture: Story = { args: { pictures: { before: null, after: null, areas: [] } } }

export const PictureMissing: Story = {
  args: { pictures: { ...button, after: { ...button.after!, url: "/pictures/missing.png" } } }
}

export const Loading: Story = { args: { isLoading: true } }

export const Magnifying: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Magnifier (M)" }))
    await userEvent.hover(await canvas.findByRole("img", { name: "Button primary, after" }))
  }
}

export const WritingComment: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Comment on the picture (C)" }))
    await userEvent.click(canvas.getAllByRole("presentation").at(-1)!)
    await userEvent.type(await screen.findByRole("textbox", { name: "Comment" }), "The corners look too sharp.")
  }
}
