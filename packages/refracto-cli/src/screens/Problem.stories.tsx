import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawProblem, type ProblemView } from "./drawProblem.ts"
import { Terminal } from "./Terminal.tsx"

interface ProblemProps extends ProblemView {
  terminal: TerminalType
}

/** Shows what any command prints when it can't go on. */
function Problem({ terminal, ...view }: ProblemProps) {
  return <Terminal text={drawProblem(view, terminal)} terminal={terminal} />
}

const meta = {
  title: "Screens/Problem",
  component: Problem,
  args: {
    message: "app.refracto.dev isn't answering. Runs on this computer still work.",
    next: "refracto status",
    nextReason: "See the newest one",
    terminal: { ...fullTerminal, rows: 8 }
  }
} satisfies Meta<typeof Problem>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const CodeExpired: Story = {
  args: { message: "The code has expired.", next: "refracto login", nextReason: "Get a new one" }
}

export const WithoutCommand: Story = {
  args: { message: "This run has no story called buton--primary. Did you mean button--primary?", next: null }
}

/** What `refracto runs start` prints while the workflow only runs by itself. */
export const NotStarted: Story = {
  args: {
    message: "Refracto's workflow can't be started by hand yet.",
    next: "refracto runs start --set-up",
    nextReason: "Open a pull request that changes this"
  }
}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 8 } } }

export const NoColor: Story = { args: { terminal: { ...otherTerminals.noColor, rows: 8 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 10 } } }
