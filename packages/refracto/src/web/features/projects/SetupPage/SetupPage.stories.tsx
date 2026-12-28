import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent } from "storybook/test"
import { PULL_REQUEST } from "../../../../../demo/demoFirstRun.ts"
import type { ProjectSetup, ProjectUsage, SetupPullRequest } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import { ReviewRefusedError } from "../../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { SetupPage } from "./SetupPage.tsx"

const PAGE = "/projects/setup/checkin"

const meta = {
  title: "Pages/Set up a project",
  component: SetupPage,
  parameters: { url: PAGE }
} satisfies Meta<typeof SetupPage>

export default meta

type Story = StoryObj<typeof meta>

const withSetup = (change: Partial<ProjectSetup>) => (demo: ReviewSource) => ({
  async loadProjectSetup(id: string) {
    const setup = await demo.loadProjectSetup(id)

    return setup && { ...setup, ...change }
  }
})

const withUsage = (change: Partial<ProjectUsage>) => ({
  source: (demo: ReviewSource) => ({
    loadProjectUsage: async (id: string) => ({ ...(await demo.loadProjectUsage(id)), ...change })
  })
})

/** The repository has a workflow already, from another project. */
export const AnotherJob: Story = {}

export const NewFile: Story = { parameters: { source: withSetup({ workflowFile: null }) } }

/** Someone clicks the button, and this is what comes back. */
const afterOpening = (openSetupPullRequest: () => Promise<SetupPullRequest>): Story => ({
  parameters: {
    source: (demo: ReviewSource) => ({ ...withSetup({ workflowFile: null })(demo), openSetupPullRequest })
  },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Open pull request" }))
  }
})

export const OpeningThePullRequest: Story = afterOpening(neverAnswers)

export const OpenPullRequest: Story = {
  parameters: { source: withSetup({ workflowFile: null, pullRequest: PULL_REQUEST }) }
}

export const NotAllowedByTheOrganization: Story = afterOpening(async () => ({
  kind: "notAllowed",
  settingsUrl: "https://github.com/organizations/contoso/settings/installations/1"
}))

export const NoNewBranches: Story = afterOpening(async () => ({ kind: "branchRefused" }))

export const NoPullRequestFromGitHub: Story = afterOpening(failsToAnswer)

export const SomeoneWhoCannotPush: Story = {
  parameters: { source: withSetup({ workflowFile: null, canPush: false }) }
}

export const ChromaticCalculation: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /The same on Chromatic/ }))
  }
}

/** Both providers charge for pictures above the plan here. */
export const VeryLargeCalculation: Story = {
  parameters: { url: `${PAGE}?runs=3000&stories=1600&sizes=2` },
  play: ChromaticCalculation.play
}

export const AdjustedEstimate: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Adjust" }))
  }
}

export const GitHubMachines: Story = { parameters: { url: `${PAGE}?on=github` } }

export const OwnCloud: Story = {
  parameters: { url: `${PAGE}?on=own&address=${encodeURIComponent("https://capture.contoso.com")}` }
}

export const OwnCloudWithoutAnAnswer: Story = {
  parameters: { url: `${PAGE}?on=own&address=${encodeURIComponent("https://nowhere.contoso.com")}` }
}

export const OwnCloudThatIsNotReady: Story = { parameters: { url: `${PAGE}?on=own&cloud=azure` } }

export const PublicCode: Story = { parameters: withUsage({ isPublic: true }) }

export const NoPushesYet: Story = { parameters: withUsage({ pushes: 0 }) }

export const UnknownStories: Story = { parameters: withUsage({ storyFiles: null }) }

export const NoAnswerFromGitHub: Story = {
  parameters: { source: () => ({ loadProjectUsage: failsToAnswer }) }
}

export const Loading: Story = { parameters: { source: () => ({ loadProjectSetup: neverAnswers }) } }

export const Failed: Story = { parameters: { source: () => ({ loadProjectSetup: failsToAnswer }) } }

export const NotConnected: Story = {
  parameters: {
    source: () => ({
      loadProjectSetup: () =>
        Promise.reject(new ReviewRefusedError("notConnected", "Connect your GitHub account to set up this project."))
    })
  }
}

export const NoSuchProject: Story = { parameters: { url: "/projects/setup/nobody" } }

export const NotAvailable: Story = {
  parameters: { source: () => ({ loadProjectSetup: async () => notImplemented("newProjects") }) }
}
