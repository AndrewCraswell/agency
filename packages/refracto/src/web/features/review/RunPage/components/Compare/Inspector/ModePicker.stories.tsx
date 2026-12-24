import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import type { Verdict } from "../../../../../../../review/model.ts"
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

/** The modes of a story, with a decision about the first few. */
function modesOf(id: string, ...verdicts: readonly Verdict[]): ModePickerProps {
  const { shots, kind } = sampleChange(id)

  return {
    shots,
    kind,
    current: shots[0]!,
    verdictOf: (shot) => verdicts[shots.indexOf(shot)] ?? null,
    onShot: fn()
  }
}

export const OneMode: Story = { args: modesOf("checkbox--checked") }

export const ChangedOnlyInDark: Story = { args: modesOf("switch--checked") }

export const NewStory: Story = { args: modesOf("card--elevated") }

export const SomeDecided: Story = { args: modesOf("card--elevated", "approved", "rejected") }

export const NewIssuesOnly: Story = {
  args: {
    ...modesOf("card--elevated"),
    shots: modesOf("card--elevated").shots.map((shot, index) => ({
      ...shot,
      isChanged: false,
      toDecide: index === 1 ? "issues" : null
    }))
  }
}

export const SomeNotCaptured: Story = {
  args: {
    ...modesOf("dropdown--open"),
    shots: modesOf("dropdown--open").shots.map((shot, index) =>
      index === 0 ? shot : { ...shot, isChanged: false, toDecide: null, isFromEarlierRun: true }
    )
  }
}

export const UnevenThemesAndSizes: Story = { args: modesOf("dropdown--open") }

export const MoreThanFit: Story = { args: modesOf("table--default") }
