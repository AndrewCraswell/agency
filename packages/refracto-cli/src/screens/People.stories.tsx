import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto people` prints in a terminal. */
interface PeopleProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Contoso",
  groups: [
    {
      name: "Invited",
      rows: [
        {
          name: "sam@contoso.com",
          details: ["", "Reviewer", "Design"],
          marks: [{ label: "Ends in 5 days", tone: "dim" }]
        },
        { name: "robin@contoso.com", details: ["", "Viewer", ""], marks: [{ label: "Expired", tone: "changed" }] }
      ]
    },
    {
      name: "People",
      rows: [
        { name: "Alex Kim", details: ["alex@contoso.com", "Admin", "Design, Web platform"] },
        { name: "Lydia Bauer", details: ["lydia@contoso.com", "Reviewer", "Design"] },
        { name: "Mona Kane", details: ["mona@contoso.com", "Viewer", ""] }
      ]
    },
    { name: "Guests", rows: [{ name: "Kim Lee", details: ["kim@fabrikam.com", "Reviewer", "Only Shop"] }] }
  ],
  empty: "Nobody like this",
  next: [{ command: "refracto people invite <email>", reason: "Invite someone" }]
}

const meta = {
  title: "Screens/People",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<PeopleProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 30 } } }

export const NoneFit: Story = { args: { terminal: { ...fullTerminal, rows: 10 }, groups: [], next: [] } }
