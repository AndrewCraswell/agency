import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import { nameState } from "../nameState.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawAsking, drawRuns, type RunsView } from "./drawRuns.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto runs` prints in a terminal. */
interface RunsProps extends Partial<RunsView> {
  terminal: TerminalType
}

const view: RunsView = {
  project: "Contoso web UI",
  waiting: [
    { name: "#142", title: "Refresh dialog and buttons", author: "Lydia Bauer", age: "12 minutes ago" },
    { name: "#139", title: "Darker body text", author: "Mona Kane", age: "2 hours ago" }
  ],
  capturing: [{ name: "#144", title: "Taller table header", author: "Lydia Bauer", age: "just now" }],
  done: [
    {
      name: "#141",
      title: "Round corners on cards",
      author: "Mona Kane",
      age: "3 hours ago",
      state: nameState("approved")
    },
    { name: "#138", title: "Larger icons", author: "Lydia Bauer", age: "yesterday", state: nameState("rejected") },
    { name: "#135", title: "Faster tests", author: "Alex Kim", age: "2 days ago", state: nameState("unchanged") }
  ],
  empty: "No runs yet",
  note: "",
  next: [
    { command: "refracto status --run 142", reason: "See what changed" },
    { command: "refracto runs --before 135", reason: "See older ones" }
  ]
}

const meta = {
  title: "Screens/Runs",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawRuns({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<RunsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 20 } } }

export const OnlySixteenColors: Story = { args: { terminal: { ...otherTerminals.basicColors, rows: 20 } } }

export const NoColor: Story = { args: { terminal: { ...otherTerminals.noColor, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 28 } } }

/** A run without a pull request has the name of its branch. */
export const LongNames: Story = {
  args: {
    terminal: otherTerminals.normal,
    capturing: [],
    waiting: [
      {
        name: "user/lydia/dialog-buttons-with-new-focus",
        title: "Refresh dialog and buttons, and move the focus to the first field",
        author: "Lydia Bauer",
        age: "12 minutes ago"
      }
    ]
  }
}

export const NoRuns: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 10 },
    waiting: [],
    capturing: [],
    done: [],
    next: [
      { command: "refracto run", reason: "Take the first pictures" },
      { command: "refracto init", reason: "Take them in every pull request" }
    ]
  }
}

export const NoneFit: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 6 },
    waiting: [],
    capturing: [],
    done: [],
    empty: "No runs like this",
    next: []
  }
}

export const Loading: Story = {
  render: ({ terminal }) => (
    <Terminal text={drawAsking("Getting the runs", 2, terminal).join("\n")} terminal={{ ...terminal, rows: 4 }} />
  )
}
