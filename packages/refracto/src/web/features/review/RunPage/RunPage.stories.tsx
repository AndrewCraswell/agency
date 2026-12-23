import type { Meta, StoryObj } from "@storybook/react-vite"
import { failsToAnswer, neverAnswers, withBlockedStories, withKnownFailure } from "../../../testing/sources.ts"
import { RunPage } from "./RunPage.tsx"

const meta = {
  title: "Pages/Run",
  component: RunPage,
  parameters: { url: "/runs/1042" }
} satisfies Meta<typeof RunPage>

export default meta

type Story = StoryObj<typeof meta>

export const Overview: Story = {}

export const SomeSelected: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("checkbox", { name: "Select Button primary" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Tabs vertical" }))
    await canvas.findByText("2 selected")
  }
}

export const OneChange: Story = { parameters: { url: "/runs/1042/button--primary" } }

export const NewAccessibilityIssues: Story = { parameters: { url: "/runs/1042/button--form" } }

export const FailedTest: Story = { parameters: { url: "/runs/1042/dialog--default" } }

export const BlockedStories: Story = { parameters: { source: withBlockedStories } }

export const ApprovedPictureMissing: Story = {
  parameters: { url: "/runs/1042/button--primary", source: withBlockedStories }
}

export const FailedStory: Story = { parameters: { url: "/runs/1042/tabs--vertical", source: withBlockedStories } }

export const KnownFailure: Story = { parameters: { url: "/runs/1041", source: withKnownFailure } }

export const OneKnownFailure: Story = {
  parameters: { url: "/runs/1041/dialog--default", source: withKnownFailure }
}

export const NewStory: Story = { parameters: { url: "/runs/1042/avatargroup--stacked" } }

export const ManyModes: Story = { parameters: { url: "/runs/1042/table--default" } }

export const OneChangeInManyScreenshots: Story = { parameters: { url: "/runs/1039/text" } }

export const Finished: Story = { parameters: { url: "/runs/1038/popover--open" } }

export const NothingChanged: Story = { parameters: { url: "/runs/1040" } }

export const TakingPictures: Story = { parameters: { url: "/runs/1044" } }

export const DidNotFinish: Story = { parameters: { url: "/runs/1037" } }

export const LoadingChanges: Story = { parameters: { source: () => ({ loadRun: neverAnswers }) } }

export const LoadingOneChange: Story = {
  parameters: { url: "/runs/1042/button--primary", source: () => ({ loadRun: neverAnswers }) }
}

export const Unavailable: Story = { parameters: { source: () => ({ loadRun: failsToAnswer }) } }

export const Missing: Story = { parameters: { url: "/runs/1" } }
