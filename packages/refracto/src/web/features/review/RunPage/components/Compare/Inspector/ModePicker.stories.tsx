import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { sampleChange } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { ModePicker, type ModePickerProps } from "./ModePicker.tsx"

const meta = {
  title: "Review/ModePicker",
  component: ModePicker,
  decorators: [withSpace({ width: 336 })]
} satisfies Meta<typeof ModePicker>

export default meta

type Story = StoryObj<typeof meta>

function modesOf(id: string): ModePickerProps {
  const { shots, kind } = sampleChange(id)

  return { shots, kind, current: shots[0]!, onShot: fn() }
}

export const OneMode: Story = { args: modesOf("checkbox--checked") }

export const ChangedOnlyInDark: Story = { args: modesOf("switch--checked") }

export const NewStory: Story = { args: modesOf("card--elevated") }

export const SomeNotCaptured: Story = {
  args: {
    ...modesOf("dropdown--open"),
    shots: modesOf("dropdown--open").shots.map((shot, index) =>
      index === 0 ? shot : { ...shot, isChanged: false, isFromEarlierRun: true }
    )
  }
}

export const UnevenThemesAndSizes: Story = { args: modesOf("dropdown--open") }

export const MoreThanFit: Story = { args: modesOf("table--default") }
