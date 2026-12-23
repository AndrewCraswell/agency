import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { crowdedRun, reviewRun } from "../../../testing/samples.ts"
import { failsToAnswer, neverAnswers, withNothingSaved } from "../../../testing/sources.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { Reviewers } from "./Reviewers.tsx"

const meta = {
  title: "Shared/Reviewers",
  component: Reviewers,
  args: { run: reviewRun },
  decorators: [withSpace({ display: "flex", justifyContent: "end", width: 400, minHeight: 560 })]
} satisfies Meta<typeof Reviewers>

export default meta

type Story = StoryObj<typeof meta>

export const Answers: Story = {}

export const Everyone: Story = { args: { showsEveryone: true } }

export const NobodyYet: Story = { args: { run: { ...reviewRun, reviewers: [] } } }

export const NoAnswersYet: Story = {
  args: { run: { ...reviewRun, reviewers: reviewRun.reviewers.filter(({ state }) => state === "waiting") } }
}

export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Reviewers/ }))
    await screen.findByRole("dialog", { name: "Reviewers" })
  }
}

export const ManyPeople: Story = {
  args: { run: crowdedRun },
  play: Open.play
}

export const ChangingOne: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Reviewers/ }))
    await userEvent.click(await screen.findByRole("button", { name: "More for Daisy Phillips" }))
    await screen.findByRole("menu")
  }
}

export const Adding: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Reviewers/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Add a reviewer" }))
    await screen.findByRole("option", { name: /Daniela Mandera/ })
  }
}

export const LookingForPeople: Story = {
  parameters: { source: () => ({ findPeople: neverAnswers }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Reviewers/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Add a reviewer" }))
    await screen.findByRole("option", { name: "Looking for people" })
  }
}

export const PeopleUnavailable: Story = {
  parameters: { source: () => ({ findPeople: failsToAnswer }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Reviewers/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Add a reviewer" }))
    await screen.findByText("People didn’t load")
  }
}

export const NotAdded: Story = {
  parameters: { source: withNothingSaved },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Reviewers/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Add a reviewer" }))
    await userEvent.click(await screen.findByRole("option", { name: /Daniela Mandera/ }))
    await screen.findByText("Daniela Mandera wasn’t added")
  }
}
