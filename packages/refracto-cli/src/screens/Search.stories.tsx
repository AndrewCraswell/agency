import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawFound, type FoundView } from "./drawFound.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto search` prints in a terminal. */
interface SearchProps extends Partial<FoundView> {
  terminal: TerminalType
}

const view: FoundView = {
  project: "Contoso web UI",
  note: "",
  groups: [
    {
      title: "Pull requests",
      rows: [
        {
          name: "#142  Refresh dialog and buttons",
          details: ["Lydia Bauer", "12 minutes ago"],
          marks: [{ label: "Needs a review", tone: "changed" }]
        }
      ],
      more: 0
    },
    { title: "Components", rows: [{ name: "Button", details: ["Inputs", "14 stories"] }], more: 0 },
    {
      title: "Stories",
      rows: [
        { name: "button--primary", details: [], marks: [{ label: "Needs a review", tone: "changed" }] },
        { name: "button--in-a-form", details: [] },
        { name: "button--subtle", details: [] }
      ],
      more: 11
    }
  ],
  next: [
    { command: "refracto status --run 142", reason: "See what changed" },
    { command: "refracto search button --kind stories", reason: "See more stories" }
  ]
}

const meta = {
  title: "Screens/Search",
  args: { terminal: { ...fullTerminal, rows: 22 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawFound({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<SearchProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 22 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 26 } } }

export const SimilarName: Story = {
  args: { note: "Nothing has “buton” in its name. This is what has “button”:" }
}

export const NothingFound: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 12 },
    note: "Nothing has “carousel” in its name",
    groups: [],
    next: []
  }
}
