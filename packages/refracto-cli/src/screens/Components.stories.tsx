import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawComponents, type ComponentsView } from "./drawComponents.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto components` prints in a terminal. */
interface ComponentsProps extends Partial<ComponentsView> {
  terminal: TerminalType
}

const view: ComponentsView = {
  project: "Contoso web UI",
  groups: [
    {
      name: "Inputs",
      components: [
        {
          name: "Button",
          details: ["14 stories", "changed 2 hours ago"],
          marks: [{ label: "Needs a review", tone: "changed" }]
        },
        {
          name: "Input",
          details: ["9 stories", "changed 3 days ago"],
          marks: [{ label: "2 accessibility issues", tone: "issues" }]
        },
        { name: "Switch", details: ["4 stories", ""] }
      ]
    },
    {
      name: "Overlays",
      components: [
        {
          name: "Dialog",
          details: ["11 stories", "changed yesterday"],
          marks: [
            { label: "Needs a review", tone: "changed" },
            { label: "Flaky", tone: "dim" }
          ]
        },
        { name: "Menu", details: ["8 stories", "changed 12 days ago"] }
      ]
    }
  ],
  empty: "No components like this",
  next: [{ command: "refracto components show inputs-button", reason: "See its stories and changes" }]
}

const meta = {
  title: "Screens/Components",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawComponents({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<ComponentsProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 24 } } }

export const NoneFit: Story = { args: { terminal: { ...fullTerminal, rows: 12 }, groups: [], next: [] } }
