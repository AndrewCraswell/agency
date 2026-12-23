import type { Meta, StoryObj } from "@storybook/react-vite"
import { notImplemented } from "../../../../review/notImplemented.ts"
import { failsToAnswer, neverAnswers, withNothingWaiting } from "../../../testing/sources.ts"
import { TeamPage } from "./TeamPage.tsx"

const meta = {
  title: "Pages/Team",
  component: TeamPage,
  parameters: { url: "/team" }
} satisfies Meta<typeof TeamPage>

export default meta

type Story = StoryObj<typeof meta>

export const ReviewsWaiting: Story = {}

export const NothingWaiting: Story = { parameters: { source: withNothingWaiting } }

export const NotAvailableYet: Story = {
  parameters: { source: () => ({ listTeam: async () => notImplemented("team") }) }
}

export const Loading: Story = { parameters: { source: () => ({ listTeam: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listTeam: failsToAnswer }) } }
