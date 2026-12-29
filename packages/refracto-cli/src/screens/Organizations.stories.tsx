import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto organizations` prints in a terminal. */
interface OrganizationsProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Organizations",
  groups: [
    { name: "Yours", rows: [{ name: "Contoso", details: ["12 projects"] }] },
    { name: "You can join", rows: [{ name: "Fabrikam", details: ["4 people"] }] }
  ],
  empty: "You aren't in an organization yet",
  next: [{ command: "refracto organizations join Fabrikam", reason: "Join it" }]
}

const meta = {
  title: "Screens/Organizations",
  args: { terminal: { ...fullTerminal, rows: 14 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<OrganizationsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 14 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 16 } } }

export const NoOrganizations: Story = {
  args: { groups: [], next: [{ command: "refracto organizations create <name>", reason: "Create one" }] }
}

/** What `refracto organizations show` prints. */
export const Settings: Story = {
  args: {
    title: "Contoso",
    groups: [
      {
        name: "",
        rows: [
          { name: "New people join as", details: ["Reviewer"] },
          { name: "Domains", details: ["contoso.com, contoso.org"], isWhole: true }
        ]
      }
    ],
    next: [{ command: "refracto domains", reason: "See who can join by themselves" }]
  }
}
