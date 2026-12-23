import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { LibraryPage } from "./LibraryPage.tsx"

const meta = {
  title: "Pages/Library",
  component: LibraryPage,
  parameters: { url: "/library" }
} satisfies Meta<typeof LibraryPage>

export default meta

type Story = StoryObj<typeof meta>

export const Pictures: Story = {}

export const List: Story = { parameters: { url: "/library?layout=list" } }

export const StorybookFromAnotherRun: Story = {
  parameters: {
    source: (demo: ReviewSource) => ({
      loadProject: async () => ({ ...(await demo.loadProject()), storybook: { url: "", runId: "1042" } })
    })
  }
}

export const NothingMatches: Story = { parameters: { url: "/library?filter=navigation%20bar" } }

export const NoComponentsYet: Story = { parameters: { source: () => ({ listComponents: async () => [] }) } }

export const Loading: Story = { parameters: { source: () => ({ listComponents: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listComponents: failsToAnswer }) } }
