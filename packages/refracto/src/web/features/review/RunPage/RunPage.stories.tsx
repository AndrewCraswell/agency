import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen, waitFor } from "storybook/test"
import type { ReviewSource } from "../../../../review/source.ts"
import {
  failsToAnswer,
  neverAnswers,
  withApproval,
  withBlockedStories,
  withChange,
  withConversation,
  withKnownFailure,
  withStoriesNotCaptured,
  withUploadingStorybook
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

export const NotCaptured: Story = {
  parameters: { source: withStoriesNotCaptured },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "9 stories not captured" }))
    const list = await canvas.findByText("With a very long account name", { exact: false })
    list.scrollIntoView()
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

export const Comments: Story = { parameters: { url: "/runs/1042?comments=open" } }

export const CommentsBesideAPicture: Story = { parameters: { url: "/runs/1042/button--primary?comments=open" } }

export const ConversationOnAPicture: Story = { parameters: { url: "/runs/1042/button--primary?comment=t2" } }

export const ConversationBesideAPicture: Story = {
  parameters: { url: "/runs/1042/button--primary?comments=open&comment=t2" }
}

export const ConversationAboutTheRun: Story = { parameters: { url: "/runs/1042?comments=open&comment=t5" } }

export const ConversationThatBlocks: Story = { parameters: { url: "/runs/1042/dropdown--open?comment=t3" } }

export const ConversationAboutAnOldPicture: Story = {
  parameters: {
    url: "/runs/1042/button--primary?comment=t2",
    source: withConversation("t2", () => ({ isPartMissing: true }))
  }
}

export const PointingAtAPart: Story = {
  parameters: { url: "/runs/1042/checkbox--checked" },
  play: async ({ canvas, userEvent }) => {
    const findTool = () => canvas.getByRole("button", { name: "Comment on the picture (C)" })
    // The tools show before the pictures do.
    await waitFor(() => expect(findTool()).toBeEnabled())
    await userEvent.click(findTool())
    await canvas.findByRole("button", { name: "Done" })
  }
}

export const NoCommentsYet: Story = { parameters: { url: "/runs/1041?comments=open" } }

export const LoadingComments: Story = {
  parameters: { url: "/runs/1042?comments=open", source: () => ({ listConversations: neverAnswers }) }
}

export const CommentsUnavailable: Story = {
  parameters: { url: "/runs/1042?comments=open", source: () => ({ listConversations: failsToAnswer }) }
}

export const AboutTheRun: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Refresh dialog and buttons" }))
    await screen.findByRole("menu")
  }
}

export const Crowded: Story = { parameters: { url: "/runs/1050", isCrowded: true } }

export const CrowdedPicture: Story = { parameters: { url: "/runs/1050/table--default", isCrowded: true } }

export const CrowdedComments: Story = { parameters: { url: "/runs/1050?comments=open", isCrowded: true } }

export const LongConversation: Story = {
  parameters: { url: "/runs/1050/table--default?comments=open&comment=b1", isCrowded: true }
}

export const EverythingApproved: Story = { parameters: { url: "/runs/1050?list=approved", isCrowded: true } }

export const EverythingRejected: Story = { parameters: { url: "/runs/1050?list=rejected", isCrowded: true } }

export const WaitingForOthers: Story = { parameters: { url: "/runs/1039", source: withApproval } }

export const Finished: Story = { parameters: { url: "/runs/1038/popover--open" } }

export const NothingChanged: Story = { parameters: { url: "/runs/1040" } }

export const NothingChangedAndNotCaptured: Story = {
  parameters: { url: "/runs/1040", source: withStoriesNotCaptured },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "9 stories not captured" }))
    await canvas.findByText(/commit 7de85d5/)
  }
}

export const TakingPictures: Story = { parameters: { url: "/runs/1044" } }

export const GettingReady: Story = {
  parameters: {
    url: "/runs/1044",
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      async loadRun(id) {
        const run = await demo.loadRun(id)

        return run && { ...run, progress: null, storybook: { state: "uploading" } }
      }
    })
  }
}

export const StorybookUploading: Story = {
  parameters: { url: "/runs/1042/button--primary", source: withUploadingStorybook },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for this story" }))
    await screen.findByText("Uploading")
  }
}

export const DidNotFinish: Story = { parameters: { url: "/runs/1037" } }

export const LoadingChanges: Story = { parameters: { source: () => ({ loadRun: neverAnswers }) } }

export const LoadingOneChange: Story = {
  parameters: { url: "/runs/1042/button--primary", source: () => ({ loadRun: neverAnswers }) }
}

export const Unavailable: Story = { parameters: { source: () => ({ loadRun: failsToAnswer }) } }

export const Missing: Story = { parameters: { url: "/runs/1" } }
