import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { notImplemented } from "../../../../../review/notImplemented.ts"
import { sampleRun } from "../../../../testing/samples.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { StartRunDialog } from "./StartRunDialog.tsx"

const meta = {
  title: "Runs/StartRunDialog",
  component: StartRunDialog,
  args: { runs: [sampleRun("1043"), sampleRun("1042"), sampleRun("1040")] },
  decorators: [withSpace({})],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await screen.findByRole("dialog")
  }
} satisfies Meta<typeof StartRunDialog>

export default meta

type Story = StoryObj<typeof meta>

export const Open: Story = {}

export const NotAvailableYet: Story = {
  parameters: { source: () => ({ startRun: async () => notImplemented("startRun") }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Start a run" }))
    await userEvent.click(await screen.findByRole("button", { name: "Start run" }))
    await screen.findByText("Starting a run from here isn’t available yet")
  }
}
