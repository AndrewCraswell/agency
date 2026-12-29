import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawDecision, type DecisionView } from "./drawDecision.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what a decision about a run in the dashboard prints in a terminal. */
interface DecisionProps extends Partial<DecisionView> {
  terminal: TerminalType
}

const run = "--run 2026-03-02T10-00-00-5123-1Z"

const view: DecisionView = {
  origin: {
    title: "Refresh dialog and buttons",
    details: ["user/lydia/dialog-buttons", "Lydia Bauer"],
    age: "12 minutes ago"
  },
  title: "Approved 3 pictures",
  stories: [
    { story: "button--primary", parts: ["light-desktop", "dark-desktop"] },
    { story: "input--error", parts: ["light-desktop"] }
  ],
  notes: ["2 stories left to review."],
  next: [{ command: `refracto show card--with-image ${run}`, reason: "See what changed" }]
}

const meta = {
  title: "Screens/Decision",
  args: { terminal: { ...fullTerminal, rows: 14 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawDecision({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<DecisionProps>

export default meta

type Story = StoryObj<typeof meta>

export const Approved: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 14 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 14 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 18 } } }

export const Rejected: Story = {
  args: {
    title: "Rejected 1 picture",
    stories: [{ story: "input--error", parts: ["light-desktop"] }],
    notes: ["2 stories left to review.", "Approvals only count once no story of this run is rejected or fails."]
  }
}

export const Ignored: Story = {
  args: {
    title: "Ignored 2 issues in 1 story",
    stories: [{ story: "input--error", parts: ["color-contrast", "label"] }]
  }
}

export const LastOne: Story = {
  args: {
    title: "Marked 1 story as flaky",
    stories: [{ story: "chart--animated", parts: [] }],
    notes: ["Nothing left to review."],
    next: []
  }
}

export const WaitingForOthers: Story = {
  args: {
    title: "Approved 2 pictures",
    stories: [{ story: "button--primary", parts: ["light-desktop", "dark-desktop"] }],
    notes: ["Nothing left to review.", "Still waiting for Mona Kane and Robin Schulz."],
    next: []
  }
}

export const TakenBack: Story = {
  args: {
    title: "Took your review back",
    notes: ["4 stories left to review."],
    next: [{ command: `refracto show button--primary ${run}`, reason: "See what changed" }]
  }
}
