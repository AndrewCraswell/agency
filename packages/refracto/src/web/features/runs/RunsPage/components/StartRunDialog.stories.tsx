import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen, type UserEventObject } from "storybook/test"
import { notImplemented } from "../../../../../review/notImplemented.ts"
import { ReviewRefusedError } from "../../../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../../../review/source.ts"
import { sampleRun } from "../../../../testing/samples.ts"
import { withLongNames } from "../../../../testing/sources.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { StartRunDialog } from "./StartRunDialog.tsx"

/** The name of an option also has its commit. */
const BRANCH_OPTION = /^user\/kat\/toolbar-icons/

const meta = {
  title: "Runs/StartRunDialog",
  component: StartRunDialog,
  args: { runs: [sampleRun("1044"), sampleRun("1043"), sampleRun("1042")] },
  decorators: [withSpace({})],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await choose(userEvent)
  }
} satisfies Meta<typeof StartRunDialog>

export default meta

type Story = StoryObj<typeof meta>

async function choose(userEvent: UserEventObject) {
  await userEvent.click(await screen.findByRole("combobox", { name: "Branch" }))
  await userEvent.click(await screen.findByRole("option", { name: BRANCH_OPTION }))
  await screen.findByText("Swap the icons in the toolbar")
}

/** Starts a run for a branch, and waits for what the app says then. */
const startWith = (changes: Partial<ReviewSource>, text: string): Story => ({
  parameters: { source: () => changes },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await choose(userEvent)
    await userEvent.click(screen.getByRole("button", { name: "Start run" }))
    await screen.findByText(text)
  }
})

/** Opens the dialog, and waits for what the app says instead of the branches. */
const openWith = (changes: Partial<ReviewSource>, text: string): Story => ({
  parameters: { source: () => changes },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await screen.findByText(text)
  }
})

export const Open: Story = {}

export const ChoosingABranch: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await userEvent.click(await screen.findByRole("combobox", { name: "Branch" }))
    await screen.findByRole("option", { name: BRANCH_OPTION })
  }
}

export const LongNames: Story = { ...ChoosingABranch, parameters: { source: withLongNames } }

export const NothingFound: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    const field = await screen.findByRole("combobox", { name: "Branch" })
    await userEvent.click(field)
    await screen.findByRole("option", { name: BRANCH_OPTION })
    await userEvent.type(field, "sidebar")
    await screen.findByText("No branch has “sidebar” in its name")
  }
}

/** The main branch is chosen first, and this one has a run going. */
export const RunGoing: Story = openWith({}, "This branch has a run going already.")

export const Loading: Story = {
  parameters: { source: () => ({ findBranches: () => new Promise(() => undefined) }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await screen.findByLabelText("Loading the newest commit")
  }
}

export const Starting: Story = startWith({ startRun: () => new Promise(() => undefined) }, "Starting run")

export const NeedsPullRequest: Story = startWith(
  { startRun: async () => ({ kind: "needsTrigger", pullRequest: null }) },
  "Refracto’s workflow can’t be started by hand yet."
)

export const WaitsForPullRequest: Story = startWith(
  {
    startRun: async () => ({
      kind: "needsTrigger",
      pullRequest: {
        title: "Let people start Refracto by hand",
        number: 128_994,
        url: "https://github.com/contoso/web-ui/pull/128994"
      }
    })
  },
  "You can start runs once the pull request is merged."
)

export const OutdatedBranch: Story = startWith(
  { startRun: async () => ({ kind: "outdatedBranch", mainBranch: "main" }) },
  "This branch has an older workflow. Merge main into it first."
)

export const NeedsAdmin: Story = startWith(
  { startRun: async () => ({ kind: "notAllowed", settingsUrl: "https://github.com/settings/installations/1" }) },
  "A GitHub admin of contoso has to allow this first."
)

export const GithubIsSilent: Story = startWith(
  {
    startRun: async () => {
      throw new Error("GitHub isn’t answering right now. Try again in a minute.")
    }
  },
  "GitHub isn’t answering. Try again in a minute."
)

export const NotConnected: Story = openWith(
  {
    findBranches: async () => {
      throw new ReviewRefusedError("notConnected", "Connect your GitHub account to start runs.")
    }
  },
  "Connect your GitHub account to start runs."
)

export const CannotPush: Story = openWith(
  {
    findBranches: async () => {
      throw new ReviewRefusedError("cannotPush", "On GitHub, you can look at contoso/web-ui but not push to it.")
    }
  },
  "On GitHub, you can look at contoso/web-ui but not push to it."
)

export const NotAvailableYet: Story = openWith(
  { findBranches: async () => notImplemented("startRun") },
  "Starting a run from here isn’t available yet"
)
