import type { Meta, StoryObj } from "@storybook/react-vite"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers, withManyModes } from "../../../testing/sources.ts"
import { SettingsPage } from "./SettingsPage.tsx"

const meta = {
  title: "Pages/Settings",
  component: SettingsPage,
  parameters: { url: "/settings" }
} satisfies Meta<typeof SettingsPage>

export default meta

type Story = StoryObj<typeof meta>

export const Preferences: Story = {}

export const Notifications: Story = { parameters: { url: "/settings?tab=notifications" } }

export const LoadingNotifications: Story = {
  parameters: { url: "/settings?tab=notifications", source: () => ({ loadEmailSettings: neverAnswers }) }
}

export const NotificationsUnavailable: Story = {
  parameters: { url: "/settings?tab=notifications", source: () => ({ loadEmailSettings: failsToAnswer }) }
}

export const NotificationsNotAvailableYet: Story = {
  parameters: {
    url: "/settings?tab=notifications",
    source: () => ({ loadEmailSettings: async () => notImplemented("emails") })
  }
}

export const Reviews: Story = { parameters: { url: "/settings?tab=reviews" } }

export const ManyRules: Story = { parameters: { url: "/settings?tab=reviews", isCrowded: true } }

export const LoadingReviews: Story = {
  parameters: { url: "/settings?tab=reviews", source: () => ({ loadReviewSettings: neverAnswers }) }
}

export const ReviewsNotAvailableYet: Story = {
  parameters: {
    url: "/settings?tab=reviews",
    source: () => ({ loadReviewSettings: async () => notImplemented("reviewRules") })
  }
}

export const Project: Story = { parameters: { url: "/settings?tab=project" } }

export const ManyModes: Story = { parameters: { url: "/settings?tab=project", source: withManyModes } }

export const NoRunYet: Story = {
  parameters: {
    url: "/settings?tab=project",
    source: (demo: ReviewSource) => ({ loadProject: async () => ({ ...(await demo.loadProject()), modes: [] }) })
  }
}

export const LoadingProject: Story = {
  parameters: { url: "/settings?tab=project", source: () => ({ loadProject: neverAnswers }) }
}

export const ProjectUnavailable: Story = {
  parameters: { url: "/settings?tab=project", source: () => ({ loadProject: failsToAnswer }) }
}
