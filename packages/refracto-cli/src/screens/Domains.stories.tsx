import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto domains` prints in a terminal. */
interface DomainsProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Contoso",
  groups: [
    {
      name: "",
      rows: [
        { name: "contoso.com", details: ["", ""], marks: [{ label: "Verified", tone: "good" }] },
        { name: "contoso.org", details: ["", ""], marks: [{ label: "Waiting for the record", tone: "new" }] },
        { name: "fabrikam.com", details: ["Checked 2 hours ago", ""], marks: [{ label: "Not found", tone: "changed" }] }
      ]
    },
    {
      name: "Add this TXT record to contoso.org",
      rows: [
        { name: "Name", details: ["_refracto.contoso.org"], isWhole: true },
        { name: "Value", details: ["refracto-verification=8Yc2mQe0vTn5sKw1rJd7"], isWhole: true }
      ]
    },
    {
      name: "Add this TXT record to fabrikam.com",
      rows: [
        { name: "Name", details: ["_refracto.fabrikam.com"], isWhole: true },
        { name: "Value", details: ["refracto-verification=3Lp9xHb6uZa4gFi2oNq8"], isWhole: true }
      ]
    }
  ],
  empty: "No domains yet",
  next: [{ command: "refracto domains check fabrikam.com", reason: "Look for the record again" }]
}

const meta = {
  title: "Screens/Domains",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<DomainsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 30 } } }

export const NoDomains: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 12 },
    groups: [],
    next: [{ command: "refracto domains add <domain>", reason: "Let everyone with an address there join" }]
  }
}
