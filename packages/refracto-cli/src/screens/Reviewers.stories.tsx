import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawChange } from "./drawChange.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto reviewers` prints in a terminal. */
interface ReviewersProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const run = "--run 2026-03-02T10-00-00-5123-1Z"

const view: GroupsView = {
  title: "Refresh dialog and buttons",
  right: "2 hours ago",
  groups: [
    {
      name: "Required",
      rows: [
        {
          name: "Lydia Bauer",
          details: ["Asked by you", "20 minutes ago"],
          marks: [{ label: "Approved", tone: "good" }]
        },
        { name: "Mona Kane", details: ["Asked by you", ""], marks: [{ label: "Waiting", tone: "changed" }] },
        {
          name: "Robin Schulz",
          details: ["Asked by Lydia Bauer", "55 minutes ago"],
          marks: [{ label: "Rejected", tone: "failed" }]
        }
      ]
    },
    {
      name: "Optional",
      rows: [
        { name: "Alex Kim", details: ["Asked by Lydia Bauer", ""], marks: [{ label: "Waiting", tone: "changed" }] }
      ]
    }
  ],
  empty: "Nobody reviews this run",
  next: [{ command: `refracto reviewers add <name> ${run}`, reason: "Ask someone to review it" }]
}

const meta = {
  title: "Screens/Reviewers",
  args: { terminal: { ...fullTerminal, rows: 16 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<ReviewersProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 16 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 16 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 22 } } }

export const NobodyAsked: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 10 },
    groups: [
      {
        name: "Required",
        rows: [{ name: "Lydia Bauer", details: ["", ""], marks: [{ label: "Waiting", tone: "changed" }] }]
      }
    ]
  }
}

export const Asked: Story = {
  args: { terminal: { ...fullTerminal, rows: 9 } },
  render: ({ terminal }) => {
    const change = {
      title: "Asked 2 people to review this run",
      items: [
        { name: "Mona Kane", detail: "Required" },
        { name: "Robin Schulz", detail: "Required" }
      ],
      next: [{ command: `refracto reviewers ${run}`, reason: "See who reviews it" }]
    }

    return <Terminal text={drawChange(change, terminal)} terminal={terminal} />
  }
}

export const RemovedLastOne: Story = {
  args: { terminal: { ...fullTerminal, rows: 9 } },
  render: ({ terminal }) => {
    const change = {
      title: "Removed 1 reviewer. The run is approved now",
      items: [{ name: "Mona Kane", detail: "" }],
      next: [{ command: `refracto reviewers ${run}`, reason: "See who reviews it" }]
    }

    return <Terminal text={drawChange(change, terminal)} terminal={terminal} />
  }
}
