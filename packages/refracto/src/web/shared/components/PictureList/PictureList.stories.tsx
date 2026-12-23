import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { reviewRun } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { leadShot } from "../../state/review.ts"
import { StatusIcon } from "../StatusIcon/StatusIcon.tsx"
import { PictureList, type PictureListEntry } from "./PictureList.tsx"

const items = reviewRun.changes.map(
  (change, index): PictureListEntry => ({
    id: change.id,
    picture: leadShot(change)?.after ?? null,
    kind: change.kind,
    title: change.title,
    subtitle: change.subtitle,
    isCurrent: index === 1,
    status: index < 3 ? <StatusIcon status="warning" /> : undefined,
    onOpen: fn()
  })
)

const meta = {
  title: "Shared/PictureList",
  component: PictureList,
  args: { label: "Changes", searchLabel: "Find a story" },
  decorators: [withSpace({ display: "flex", height: 640, padding: 0 })]
} satisfies Meta<typeof PictureList>

export default meta

type Story = StoryObj<typeof meta>

export const Grouped: Story = {
  args: {
    groups: [
      { id: "attention", label: "Needs attention", items: items.slice(0, 3) },
      { id: "change", label: "Changes", items: items.slice(3) }
    ]
  }
}

export const One: Story = { args: { groups: [{ id: "change", label: "Changes", items: items.slice(1, 2) }] } }
