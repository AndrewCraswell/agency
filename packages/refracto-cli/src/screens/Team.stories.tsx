import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto teams show` prints in a terminal. */
interface TeamProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Design",
  right: "Contoso",
  groups: [
    {
      name: "People",
      rows: [
        { name: "Alex Kim", details: ["alex@contoso.com", "Admin"] },
        { name: "Lydia Bauer", details: ["lydia@contoso.com", "Reviewer"] },
        { name: "Mona Kane", details: ["mona@contoso.com", "Viewer"] }
      ],
      empty: "Nobody yet"
    },
    {
      name: "Projects",
      rows: [
        { name: "Contoso web UI", details: ["contoso/web-ui/packages/web"] },
        { name: "Icons", details: ["contoso/icons"], marks: [{ label: "Only this team", tone: "dim" }] }
      ],
      empty: "None yet"
    }
  ],
  empty: "",
  next: [{ command: "refracto teams add Design <people>", reason: "Add people" }]
}

const meta = {
  title: "Screens/Team",
  args: { terminal: { ...fullTerminal, rows: 18 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<TeamProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 18 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 24 } } }

export const New: Story = {
  args: {
    groups: [
      { name: "People", rows: [], empty: "Nobody yet" },
      { name: "Projects", rows: [], empty: "None yet" }
    ]
  }
}
