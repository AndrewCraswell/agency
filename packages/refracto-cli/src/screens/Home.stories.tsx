import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawHome, type HomeView } from "./drawHome.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto` prints in the folder of a project. */
interface HomeProps extends Partial<HomeView> {
  terminal: TerminalType
}

const view: HomeView = {
  project: "Contoso web UI",
  person: "Alex Kim, Contoso",
  waiting: [
    { name: "#142", title: "Refresh dialog and buttons", author: "Lydia Bauer", age: "12 minutes ago" },
    { name: "#139", title: "Darker body text", author: "Mona Kane", age: "2 hours ago" }
  ],
  capturing: [{ name: "#144", title: "Taller table header", author: "Lydia Bauer", age: "just now" }],
  hasRuns: true,
  address: "https://app.refracto.dev/projects/k3v9x2m7q4w8r1t6y5z0/runs"
}

const meta = {
  title: "Screens/Home",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawHome({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<HomeProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 20 } } }

export const OnlySixteenColors: Story = { args: { terminal: { ...otherTerminals.basicColors, rows: 20 } } }

export const NoColor: Story = { args: { terminal: { ...otherTerminals.noColor, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 26 } } }

/** Names and titles can be longer than the window. */
export const LongNames: Story = {
  args: {
    terminal: otherTerminals.normal,
    waiting: [
      {
        name: "user/lydia/dialog-buttons-with-new-focus",
        title: "Refresh dialog and buttons, and move the focus to the first field",
        author: "Lydia Bauer",
        age: "12 minutes ago"
      },
      { name: "#139", title: "Darker body text", author: "Mona Kane", age: "2 hours ago" }
    ]
  }
}

export const NothingToReview: Story = {
  args: { terminal: { ...fullTerminal, rows: 10 }, waiting: [], capturing: [] }
}

export const NoRuns: Story = {
  args: { terminal: { ...fullTerminal, rows: 10 }, waiting: [], capturing: [], hasRuns: false }
}
