import type { Meta, StoryObj } from "@storybook/react-vite"
import { exampleCounts } from "../fixtures/exampleRun.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawFinishedRun, drawRunHeading, type FinishedRunView } from "./drawRun.ts"
import { Terminal } from "./Terminal.tsx"

interface FinishedRunProps extends Partial<FinishedRunView> {
  terminal: TerminalType
}

const origin = { project: "Contoso web UI", branch: "user/lydia/dialog-buttons" }

const view: FinishedRunView = {
  pictures: 760,
  stories: exampleCounts.unchanged + 8,
  ms: 47_000,
  counts: exampleCounts,
  notes: [],
  next: [
    { command: "refracto review", reason: "Go through them" },
    { command: "refracto open", reason: "See them in the browser" }
  ]
}

/** Shows what `refracto run` prints in a terminal at the end. */
function FinishedRun({ terminal, ...changes }: FinishedRunProps) {
  const text = [drawRunHeading(origin, terminal), drawFinishedRun({ ...view, ...changes }, terminal)].join("\n")

  return <Terminal text={text} terminal={terminal} />
}

const meta = {
  title: "Screens/Finished run",
  component: FinishedRun,
  args: { terminal: { ...fullTerminal, rows: 24 } }
} satisfies Meta<typeof FinishedRun>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const NothingChanged: Story = {
  args: { counts: { unchanged: exampleCounts.unchanged + 8 }, ms: 41_000, next: [] }
}

export const WithNotes: Story = {
  args: {
    notes: [
      "2 pictures were unstable, but matched on a second try.",
      "Stories loaded files from other hosts, which can make captures unrepeatable: fonts.contoso.com."
    ]
  }
}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 24 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 24 } } }
