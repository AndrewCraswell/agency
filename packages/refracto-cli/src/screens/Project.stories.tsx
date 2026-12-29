import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawGroups, type GroupsView } from "./drawGroups.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto projects show` prints in a terminal. */
interface ProjectProps extends Partial<GroupsView> {
  terminal: TerminalType
}

const view: GroupsView = {
  title: "Contoso web UI",
  right: "Contoso",
  groups: [
    {
      name: "",
      rows: [
        { name: "Repository", details: ["contoso/web-ui"] },
        { name: "Folder", details: ["packages/web"] },
        { name: "Open to", details: ["Design, Web platform"] },
        { name: "Setup", details: ["Waits for its workflow"] },
        {
          name: "Address",
          details: ["https://app.refracto.dev/projects/k3v9x2m7q4w8r1t6y5z0"],
          isWhole: true
        }
      ]
    }
  ],
  empty: "",
  next: [{ command: "refracto projects setup k3v9x2m7q4w8r1t6y5z0", reason: "Open a pull request with the workflow" }]
}

const meta = {
  title: "Screens/Project",
  args: { terminal: { ...fullTerminal, rows: 14 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawGroups({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<ProjectProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 14 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 18 } } }

/** What `refracto projects usage` prints. */
export const Usage: Story = {
  args: {
    right: "",
    groups: [
      {
        name: "",
        rows: [
          { name: "Pushes in the last month", details: ["420"] },
          { name: "Files with stories", details: ["96"] },
          { name: "Repository", details: ["Private"] }
        ]
      }
    ],
    next: []
  }
}
