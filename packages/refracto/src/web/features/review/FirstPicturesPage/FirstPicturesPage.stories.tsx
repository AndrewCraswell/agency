import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen, waitFor } from "storybook/test"
import type { RunDetails } from "../../../../review/model.ts"
import type { RefusalReason } from "../../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { withStartingIssues } from "../../../testing/firstPictures.ts"
import { failsToAnswer, neverAnswers, withLongNames } from "../../../testing/sources.ts"
import { FirstPicturesPage } from "./FirstPicturesPage.tsx"

const PAGE = "/runs/900/first-pictures"

const meta = {
  title: "Pages/First pictures",
  component: FirstPicturesPage,
  parameters: { url: PAGE }
} satisfies Meta<typeof FirstPicturesPage>

export default meta

type Story = StoryObj<typeof meta>

const refusing = (reason: RefusalReason): Story => ({
  parameters: {
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      loadReviewAccess: async () => ({ ...(await demo.loadReviewAccess()), refusal: { reason, message: "" } })
    })
  }
})

const withRun = (edit: (run: RunDetails) => RunDetails) => ({
  source: (demo: ReviewSource): Partial<ReviewSource> => ({
    async loadRun(id) {
      const run = await demo.loadRun(id)

      return run && edit(run)
    }
  })
})

const openDialog: Story["play"] = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "Approve all" }))
  await screen.findByRole("dialog", { name: /^Approve \d+ pictures\?$/ })
}

const approve: Story["play"] = async (context) => {
  await openDialog(context)
  await context.userEvent.click(screen.getByRole("button", { name: "Approve" }))
}

export const JustOpened: Story = {}

export const EverythingLoaded: Story = {
  parameters: withRun((run) => ({ ...run, changes: run.changes.filter(({ failure }) => failure === null) }))
}

/** On someone's own computer, the project has no repository to show. */
export const OnThisComputer: Story = {
  parameters: { source: () => ({ loadReviewAccess: async () => ({ repository: null, folder: null, refusal: null }) }) }
}

export const Loading: Story = { parameters: { source: () => ({ loadRun: neverAnswers }) } }

export const NotLoaded: Story = { parameters: { source: () => ({ loadRun: failsToAnswer }) } }

export const NothingFound: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find a component" }), "calendar")
    await canvas.findByText("No components match")
  }
}

export const Approving: Story = { play: openDialog }

export const ApprovingWithIssues: Story = { parameters: { source: withStartingIssues }, play: openDialog }

export const Saving: Story = {
  parameters: { source: () => ({ submitReview: neverAnswers }) },
  play: async (context) => {
    await approve(context)
    await context.canvas.findByRole("progressbar", { name: "Saving in the pull request" })
    await waitFor(() => {
      if (screen.queryByRole("dialog")) {
        throw new Error("The dialog is still open.")
      }
    })
  }
}

export const NotSaved: Story = {
  parameters: {
    source: () => ({
      submitReview: async () => {
        throw new Error("The branch changed in between.")
      }
    })
  },
  play: async (context) => {
    await approve(context)
    await context.canvas.findByText(/The branch changed in between/)
  }
}

export const DidNotLoad: Story = { parameters: { url: `${PAGE}?show=broken` } }

export const DidNotLoadWithLongNames: Story = { parameters: { url: `${PAGE}?show=broken`, source: withLongNames } }

export const GitHubNotConnected: Story = refusing("notConnected")

export const ConnectionExpired: Story = refusing("connectionExpired")

export const Viewer: Story = refusing("viewer")

export const NoWriteAccess: Story = refusing("cannotPush")
