import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen, within } from "storybook/test"
import type { ReviewSource } from "../../../../review/source.ts"
import {
  failsToAnswer,
  neverAnswers,
  withBlockedStories,
  withChange,
  withKnownFailure
} from "../../../testing/sources.ts"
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

export const NothingMatches: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find a change" }), "navigation bar")
    await canvas.findByText("Nothing matches")
  }
}

export const WithNote: Story = {
  parameters: {
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      async loadRun(id) {
        const run = await demo.loadRun(id)

        return run && { ...run, note: "Some fonts didn’t load, so text may look different." }
      }
    })
  }
}

export const ChoosingAnotherRun: Story = {
  play: async ({ canvas, userEvent }) => {
    // The header shows before the changes load, and takes its menu with it when they arrive.
    await canvas.findByRole("searchbox", { name: "Find a change" })
    await userEvent.click(within(canvas.getByRole("heading", { level: 1 })).getByRole("button"))
    await screen.findByRole("menuitem", { name: "All runs" })
  }
}

export const OneChange: Story = { parameters: { url: "/runs/1042/button--primary" } }

export const NewAccessibilityIssues: Story = { parameters: { url: "/runs/1042/button--form" } }

export const AcceptedIssue: Story = {
  parameters: {
    url: "/runs/1042/button--form",
    source: withChange("button--form", ({ issues }) => ({
      issues: issues.map((issue) => ({ ...issue, isAccepted: true }))
    }))
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("tab", { name: /^Accessibility/ }))
    await canvas.findAllByText("Accepted")
  }
}

export const NoIssues: Story = {
  parameters: {
    url: "/runs/1042/button--primary",
    source: withChange("button--primary", () => ({ issues: [] }))
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("tab", { name: /^Accessibility/ }))
    await canvas.findByText("No issues found")
  }
}

export const DetailsOpen: Story = {
  parameters: { url: "/runs/1042/button--primary" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Details" }))
    await canvas.findByText("Chromium")
  }
}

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

export const DetailsHidden: Story = {
  parameters: { url: "/runs/1042/table--default" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Hide details (I)" }))
    await userEvent.click(await canvas.findByRole("button", { name: /^Light/ }))
    await screen.findByRole("menu")
  }
}

export const OneChangeInManyScreenshots: Story = { parameters: { url: "/runs/1039/text" } }

export const Finished: Story = { parameters: { url: "/runs/1038/popover--open" } }

export const NothingChanged: Story = { parameters: { url: "/runs/1040" } }

export const TakingPictures: Story = { parameters: { url: "/runs/1044" } }

export const GettingReady: Story = {
  parameters: {
    url: "/runs/1044",
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      async loadRun(id) {
        const run = await demo.loadRun(id)

        return run && { ...run, progress: null }
      }
    })
  }
}

export const DidNotFinish: Story = { parameters: { url: "/runs/1037" } }

export const LoadingChanges: Story = { parameters: { source: () => ({ loadRun: neverAnswers }) } }

export const LoadingOneChange: Story = {
  parameters: { url: "/runs/1042/button--primary", source: () => ({ loadRun: neverAnswers }) }
}

export const Unavailable: Story = { parameters: { source: () => ({ loadRun: failsToAnswer }) } }

export const Missing: Story = { parameters: { url: "/runs/1" } }
