import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto teams` prints in a terminal. */
interface TeamsProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Contoso",
  groups: [
    {
      name: "",
      rows: [
        { name: "Design", details: ["4 people", "12 projects"], marks: [{ label: "Yours", tone: "new" }] },
        { name: "Mobile apps", details: ["1 person", "1 project"] },
        { name: "Web platform", details: ["9 people", "every project"] }
      ]
    }
  ],
  empty: "No teams yet",
  next: [{ command: "refracto teams show Design", reason: "See its people and projects" }]
}

const meta = {
  title: "Screens/Teams",
  args: { terminal: { ...fullTerminal, rows: 12 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<TeamsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 12 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 16 } } }

export const NoTeams: Story = { args: { groups: [], next: [] } }
