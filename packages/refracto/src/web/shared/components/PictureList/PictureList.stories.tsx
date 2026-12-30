import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { leadShot } from "../../../../review/leadShot.ts"
import { reviewRun } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { StatusIcon } from "../StatusIcon/StatusIcon.tsx"
import { PictureList, type PictureListEntry } from "./PictureList.tsx"

const items = reviewRun.changes.map((change, index): PictureListEntry => ({
  id: change.id,
  picture: leadShot(change)?.after ?? null,
  kind: change.kind,
  title: change.title,
  subtitle: change.subtitle,
  isCurrent: index === 1,
  status: index < 3 ? <StatusIcon status="warning" /> : undefined,
  address: { to: "/runs/$runId/$changeId", params: { runId: reviewRun.id, changeId: change.id } }
}))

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

const select = (index: number) => ({ isSelected: index < 5, onSelect: fn() })
const sizes = ["small", "medium", "large", "extra large"]

/** Items with the same title are selected together, and the first title has only some of its items selected. */
export const SelectedByTitle: Story = {
  args: {
    mostSingleItems: 3,
    groups: [
      {
        id: "change",
        label: "Changes",
        items: items.slice(0, 3).flatMap((item, position) =>
          sizes.map((subtitle, index) => ({
            ...item,
            id: `${item.id}-${subtitle}`,
            subtitle,
            isCurrent: position === 0 && index === 0,
            picture: items[index]?.picture ?? null,
            selection: select(position === 0 ? index * 2 : position + 3)
          }))
        )
      }
    ]
  }
}
