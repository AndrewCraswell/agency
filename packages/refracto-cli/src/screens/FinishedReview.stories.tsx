import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawReviewEnd, type ReviewEndView } from "./drawReviewEnd.ts"
import { Terminal } from "./Terminal.tsx"

interface FinishedReviewProps extends ReviewEndView {
  terminal: TerminalType
}

/** Shows what `refracto review` leaves in the terminal. */
function FinishedReview({ terminal, ...view }: FinishedReviewProps) {
  return <Terminal text={drawReviewEnd(view, terminal)} terminal={terminal} />
}

const meta = {
  title: "Screens/Finished review",
  component: FinishedReview,
  args: {
    terminal: { ...fullTerminal, rows: 26 },
    title: "Refresh dialog and buttons",
    isDone: true,
    approved: 34,
    rejected: 0,
    ignored: [{ id: "button--in-a-form", reason: "Fix is planned" }],
    rejectedIssues: 0,
    left: 0,
    next: []
  }
} satisfies Meta<typeof FinishedReview>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 26 } } }

export const OnlyLetters: Story = { args: { terminal: otherTerminals.onlyLetters } }

export const NarrowWindow: Story = { args: { terminal: otherTerminals.narrow } }

export const StoppedEarly: Story = {
  args: {
    isDone: false,
    approved: 2,
    rejected: 1,
    ignored: [],
    left: 9,
    next: [{ command: "refracto review", reason: "Go on with the others" }]
  }
}

export const WithRejected: Story = {
  args: {
    isDone: false,
    approved: 10,
    rejected: 1,
    ignored: [],
    rejectedIssues: 1,
    next: [{ command: "refracto run", reason: "Check again after a fix" }]
  }
}
