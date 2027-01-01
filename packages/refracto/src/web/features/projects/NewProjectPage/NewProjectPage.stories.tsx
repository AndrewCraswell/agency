import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen, userEvent } from "storybook/test"
import type { NewProjectOptions } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers, withLongNames } from "../../../testing/sources.ts"
import { NewProjectPage } from "./NewProjectPage.tsx"

const meta = {
  title: "Pages/New project",
  component: NewProjectPage,
  parameters: { url: "/projects/new" }
} satisfies Meta<typeof NewProjectPage>

export default meta

type Story = StoryObj<typeof meta>

const withOptions = (change: (options: NewProjectOptions) => Partial<NewProjectOptions>) => ({
  source: (demo: ReviewSource) => ({
    async loadNewProjectOptions() {
      const options = await demo.loadNewProjectOptions()

      return { ...options, ...change(options) }
    }
  })
})

export const NewProject: Story = {}

export const LongNames: Story = { parameters: { source: withLongNames } }

const storybookStep = { url: "/projects/new?step=storybook" }

export const ForItsTeams: Story = {
  parameters: storybookStep,
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("combobox", { name: "Teams" }))
    await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Booking" }))
    await userEvent.keyboard("{Escape}")
    await userEvent.click(await canvas.findByRole("combobox", { name: "Who can open it" }))
    await userEvent.click(await screen.findByRole("option", { name: "Only Booking" }))
  }
}

export const ChoosingTeams: Story = {
  parameters: storybookStep,
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("combobox", { name: "Teams" }))
    await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Booking" }))
  }
}

export const ManyRepositories: Story = { parameters: { isCrowded: true } }

export const SeveralOrganizations: Story = {
  parameters: withOptions(({ organizations }) => ({
    organizations: organizations.flatMap((organization) => [
      organization,
      { ...organization, id: "fabrikam", name: "Fabrikam" }
    ])
  }))
}

export const ManyStorybooks: Story = {
  parameters: {
    source: (demo: ReviewSource) => ({
      async findStorybooks(repository: string) {
        const storybooks = await demo.findStorybooks(repository)

        return [1, 2, 3, 4].flatMap((copy) =>
          storybooks.map((storybook) => ({ ...storybook, folder: `${storybook.folder}-${copy}` }))
        )
      }
    })
  }
}

export const NoStorybook: Story = { parameters: { url: "/projects/new?repository=contoso/booking-api" } }

export const NoWriteAccess: Story = { parameters: { url: "/projects/new?repository=contoso/mobile-app" } }

export const AlreadyAProject: Story = {
  parameters: { url: "/projects/new?repository=contoso/brand-assets&step=storybook" },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Create project" }))
    await expect(await canvas.findByText("contoso/brand-assets is already a project")).toBeVisible()
  }
}

export const NoSuchRepository: Story = {
  play: async ({ canvas }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find a repository" }), "storefrnt")
  }
}

export const NotConnected: Story = { parameters: withOptions(() => ({ isConnected: false, accounts: [] })) }

export const CouldNotConnect: Story = {
  parameters: { ...NotConnected.parameters, url: "/projects/new?connection=declined" }
}

export const NoRepositoriesYet: Story = { parameters: withOptions(() => ({ accounts: [] })) }

export const WaitingForAnOwner: Story = {
  parameters: withOptions(({ accounts }) => ({
    accounts: accounts.slice(0, 1).map((account) => ({ ...account, isWaiting: true }))
  }))
}

export const ForAViewer: Story = {
  parameters: withOptions(({ organizations }) => ({
    organizations: organizations.map((organization) => ({ ...organization, canCreate: false }))
  }))
}

export const NotBuiltYet: Story = {
  parameters: { source: () => ({ loadNewProjectOptions: async () => notImplemented("newProjects") }) }
}

export const Loading: Story = { parameters: { source: () => ({ loadNewProjectOptions: neverAnswers }) } }

export const LookingForStorybooks: Story = { parameters: { source: () => ({ findStorybooks: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listRepositories: failsToAnswer }) } }
