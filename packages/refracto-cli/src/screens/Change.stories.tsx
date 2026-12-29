import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawChange, type ChangeView } from "./drawChange.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto teams add` prints in a terminal. */
interface ChangeProps extends Partial<ChangeView> {
  terminal: TerminalType
}

const view: ChangeView = {
  title: "Added 2 people to Design",
  items: [
    { name: "Lydia Bauer", detail: "lydia@contoso.com" },
    { name: "Mona Kane", detail: "mona@contoso.com" }
  ],
  next: []
}

const meta = {
  title: "Screens/Change",
  args: { terminal: { ...fullTerminal, rows: 8 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawChange({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<ChangeProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** What `refracto teams create` prints. */
export const Created: Story = {
  args: {
    title: "Created the team Design",
    items: [],
    next: [{ command: "refracto teams add Design <people>", reason: "Add people" }]
  }
}

/** What `refracto people invite` prints. */
export const Invited: Story = {
  args: {
    title: "Invited 2 people",
    items: [
      { name: "robin@contoso.com", detail: "" },
      { name: "sam@contoso.com", detail: "Sent again" }
    ]
  }
}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 8 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 12 } } }
