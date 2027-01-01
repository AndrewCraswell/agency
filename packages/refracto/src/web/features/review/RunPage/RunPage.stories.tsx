import type { Meta, StoryObj } from "@storybook/react-vite"
import { mapValues } from "es-toolkit"
import { expect, screen, waitFor, within } from "storybook/test"
import type { ReviewSource } from "../../../../review/source.ts"
import { setDetailsPanel } from "../../../testing/detailsPanel.ts"
import {
  CLOSED_RUN,
  failsToAnswer,
  neverAnswers,
  withApproval,
  withBlockedStories,
  withChange,
  withClosedPullRequest,
  withConversation,
  withKnownFailure,
  withLongNames,
  withLongTestError,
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

export const JustOpened: Story = {}

/** A newer run of the same branch has results, so nobody has to review this one anymore. */
export const Replaced: Story = {
  parameters: { url: "/runs/1041b/button--primary" }
}

/** Someone merged the pull request before anyone answered the run. */
export const Closed: Story = {
  parameters: { url: `/runs/${CLOSED_RUN}/button--primary`, source: withClosedPullRequest }
}

export const ApprovingAll: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Approve all" }))
    await screen.findByRole("dialog", { name: /^Approve \d+ screenshots\?$/ })
  }
}

export const SomeSelected: Story = {
  parameters: { url: "/runs/1042/button--primary" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("checkbox", { name: "Select Button primary" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Card elevated" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Select Tabs vertical" }))
    await canvas.findByText("3 selected")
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

export const OneModeDecided: Story = {
  parameters: { url: "/runs/1042/card--elevated" },
  play: async ({ canvas, userEvent }) => {
    // The bar is drawn again once the picture is there.
    await waitFor(() => expect(canvas.getByRole("button", { name: "Comment on the picture (C)" })).toBeEnabled())
    await userEvent.click(canvas.getByRole("button", { name: "Approve" }))
    await setDetailsPanel(true)
    await within(await canvas.findByRole("region", { name: "Modes" })).findByRole("img", { name: "Approved" })
  }
}

export const ModeWithoutChange: Story = { parameters: { url: "/runs/1042/switch--checked?mode=light-d" } }

export const NewBaseline: Story = {
  parameters: {
    url: "/runs/1042/button--primary",
    source: withChange("button--primary", ({ shots }) => ({
      shots: shots.map((shot) => ({ ...shot, isChanged: false, percent: 0, areas: [], styles: null }))
    }))
  }
}

export const OnlyNewIssues: Story = {
  parameters: {
    url: "/runs/1042/button--form",
    source: withChange("button--form", ({ shots }) => ({
      shots: shots.map((shot) => ({
        ...shot,
        isChanged: false,
        toDecide: "issues" as const,
        percent: 0,
        areas: [],
        styles: null
      }))
    }))
  }
}

export const NewAccessibilityIssues: Story = { parameters: { url: "/runs/1042/button--form" } }

export const IgnoredIssue: Story = {
  parameters: {
    url: "/runs/1042/button--form",
    source: withChange("button--form", ({ issues }) => ({
      issues: issues.map((issue) => ({
        ...issue,
        states: mapValues({ ...issue.states }, () => "ignored" as const),
        reasons: mapValues({ ...issue.states }, () => "Fix is planned")
      }))
    }))
  },
  play: async ({ canvas, userEvent }) => {
    await setDetailsPanel(true)
    await userEvent.click(await canvas.findByRole("tab", { name: /^Accessibility/ }))
    await userEvent.click(await canvas.findByRole("button", { name: /^Ignored/ }))
    await canvas.findByText("button-name")
  }
}

export const NoIssues: Story = {
  parameters: {
    url: "/runs/1042/button--primary",
    source: withChange("button--primary", () => ({ issues: [] }))
  },
  play: async ({ canvas, userEvent }) => {
    await setDetailsPanel(true)
    await userEvent.click(await canvas.findByRole("tab", { name: /^Accessibility/ }))
    await canvas.findByRole("list", { name: "Passed" })
  }
}

export const DetailsOpen: Story = {
  parameters: { url: "/runs/1042/button--primary" },
  play: async ({ canvas, userEvent }) => {
    await setDetailsPanel(true)
    await userEvent.click(await canvas.findByRole("button", { name: "Details" }))
    await canvas.findByText(/^Chromium/)
  }
}

export const FailedTest: Story = { parameters: { url: "/runs/1042/dialog--default" } }

export const LongTestError: Story = {
  parameters: { url: "/runs/1042/dialog--default", source: withLongTestError }
}

export const ApprovedPictureMissing: Story = {
  parameters: { url: "/runs/1042/button--primary", source: withBlockedStories }
}

export const FailedStory: Story = { parameters: { url: "/runs/1042/tabs--vertical", source: withBlockedStories } }

export const KnownFailure: Story = {
  parameters: { url: "/runs/1041/dialog--default", source: withKnownFailure }
}

export const NewStory: Story = { parameters: { url: "/runs/1042/avatargroup--stacked" } }

export const ManyModes: Story = { parameters: { url: "/runs/1042/table--default" } }

export const DetailsHidden: Story = {
  parameters: { url: "/runs/1042/table--default" },
  play: async ({ canvas, userEvent }) => {
    await setDetailsPanel(false)
    await userEvent.click(await canvas.findByRole("button", { name: /^Light/ }))
    await screen.findByRole("menu")
  }
}

export const MarkedAsFlaky: Story = { parameters: { url: "/runs/1042/toast--success" } }

export const OneChangeInManyScreenshots: Story = { parameters: { url: "/runs/1039/text" } }

export const Comments: Story = { parameters: { url: "/runs/1042?comments=open" } }

export const CommentsWithLongNames: Story = {
  parameters: { url: "/runs/1042?comments=open", source: withLongNames }
}

export const CommentsBesideAPicture: Story = { parameters: { url: "/runs/1042/button--primary?comments=open" } }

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
    await canvas.findByRole("button", { name: "Comment on the picture (C)", pressed: true })
    // The pointer stays on the tool, so its tooltip opens a moment later.
    await screen.findByRole("tooltip", { name: "Comment on the picture (C)" })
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
  parameters: { url: "/runs/1042/button--primary" },
  play: async ({ canvas, userEvent }) => {
    // The run's name shows while the rest still loads, and the picture is of the finished page.
    await waitFor(() => expect(canvas.getByRole("button", { name: "Comment on the picture (C)" })).toBeEnabled())
    await userEvent.click(canvas.getByRole("button", { name: "Refresh dialog and buttons" }))
    await screen.findByRole("menu")
  }
}

export const Crowded: Story = { parameters: { url: "/runs/1050/table--default", isCrowded: true } }

export const CrowdedComments: Story = { parameters: { url: "/runs/1050?comments=open", isCrowded: true } }

export const LongConversation: Story = {
  parameters: { url: "/runs/1050/table--default?comments=open&comment=b1", isCrowded: true }
}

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

export const Loading: Story = { parameters: { source: () => ({ loadRun: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ loadRun: failsToAnswer }) } }

export const Missing: Story = { parameters: { url: "/runs/1" } }
