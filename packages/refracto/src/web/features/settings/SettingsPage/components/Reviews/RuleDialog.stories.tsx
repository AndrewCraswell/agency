import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, screen } from "storybook/test"
import { sampleRule } from "../../../../../testing/samples.ts"
import { failsToAnswer, neverAnswers } from "../../../../../testing/sources.ts"
import { RuleDialog } from "./RuleDialog.tsx"

const meta = {
  title: "Settings/RuleDialog",
  component: RuleDialog,
  args: { isOpen: true, onClose: fn(), onSave: fn() }
} satisfies Meta<typeof RuleDialog>

export default meta

type Story = StoryObj<typeof meta>

/** Waits until the dialog has its full size, because the list takes its width from the field in it. */
async function findField(): Promise<HTMLElement> {
  const dialog = await screen.findByRole("dialog")
  await Promise.all(dialog.getAnimations().map(({ finished }) => finished))

  return screen.findByRole("combobox", { name: "Who is asked" })
}

const openList: Story["play"] = async ({ userEvent }) => {
  await userEvent.click(await findField())
}

export const Add: Story = {}

export const Change: Story = { args: { rule: sampleRule("Accessibility crew") } }

export const PeopleAndTeams: Story = {
  play: async (context) => {
    await openList?.(context)
    await screen.findByRole("group", { name: "Teams" })
  }
}

export const NobodyFound: Story = {
  play: async ({ userEvent }) => {
    await userEvent.type(await findField(), "Zoltan")
    await screen.findByText("Nobody is called “Zoltan”")
  }
}

export const LoadingPeople: Story = { parameters: { source: () => ({ findPeople: neverAnswers }) }, play: openList }

export const PeopleUnavailable: Story = {
  parameters: { source: () => ({ findPeople: failsToAnswer }) },
  play: async (context) => {
    await openList?.(context)
    await screen.findByText("People didn’t load")
  }
}
