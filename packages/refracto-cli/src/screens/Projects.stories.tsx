import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto projects` prints in a terminal. */
interface ProjectsProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Contoso",
  groups: [
    {
      name: "Design",
      rows: [
        {
          name: "Contoso web UI",
          details: ["contoso/web-ui/packages/web", "312 stories", "12 minutes ago"],
          marks: [{ label: "2 need a review", tone: "changed" }]
        },
        { name: "Icons", details: ["contoso/icons", "48 stories", "yesterday"] }
      ]
    },
    {
      name: "Web platform",
      rows: [
        { name: "Mail", details: ["contoso/mail", "", ""], marks: [{ label: "Needs its workflow", tone: "new" }] },
        { name: "Calendar", details: ["contoso/calendar", "96 stories", "3 days ago"] }
      ]
    },
    {
      name: "In no team",
      rows: [{ name: "Docs", details: ["contoso/docs", "", ""], marks: [{ label: "No runs yet", tone: "dim" }] }]
    }
  ],
  empty: "No projects yet",
  next: [{ command: 'refracto runs --project "Contoso web UI"', reason: "See its runs" }]
}

const meta = {
  title: "Screens/Projects",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<ProjectsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 26 } } }

export const NoProjects: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 12 },
    groups: [],
    next: [{ command: "refracto projects create", reason: "Create one for this folder" }]
  }
}
