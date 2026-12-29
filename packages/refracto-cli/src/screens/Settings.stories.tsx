import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto settings` prints in a terminal. */
interface SettingsProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const current = {
  name: "",
  rows: [
    { name: "Ignore changes smaller than", details: ["Ignore nothing"] },
    { name: "Call a story flaky after", details: ["3 of 50 runs"] },
    { name: "Block new accessibility issues", details: ["On"] }
  ]
}

const view: GroupsView = {
  title: "Contoso web UI",
  groups: [current],
  empty: "",
  next: [{ command: "refracto settings set --help", reason: "See how to change them" }]
}

const proposed = {
  name: "Once #153 is merged",
  rows: [
    { name: "Ignore changes smaller than", details: ["0.1%"] },
    { name: "Pull request", details: ["https://github.com/contoso/web-ui/pull/153"], isWhole: true }
  ]
}

const meta = {
  title: "Screens/Settings",
  args: { terminal: { ...fullTerminal, rows: 10 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<SettingsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** An open pull request changes them. */
export const WithPullRequest: Story = {
  args: { terminal: { ...fullTerminal, rows: 14 }, groups: [current, proposed] }
}

export const OnlyLetters: Story = {
  args: { terminal: { ...otherTerminals.onlyLetters, rows: 14 }, groups: [current, proposed] }
}

export const NarrowWindow: Story = {
  args: { terminal: { ...otherTerminals.narrow, rows: 20 }, groups: [current, proposed] }
}
