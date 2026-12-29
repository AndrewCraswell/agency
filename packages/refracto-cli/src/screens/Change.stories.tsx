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

/** What `refracto runs start` prints. */
export const StartedRun: Story = {
  args: {
    title: "Started a run of user/lydia/dialog-buttons",
    items: [
      { name: "Newest commit", detail: "Refresh dialog and buttons" },
      {
        name: "Address",
        detail: "https://app.refracto.dev/projects/k3v9x2m7q4w8r1t6y5z0/runs/2026-03-02T10-00-00-5123-1Z"
      }
    ],
    next: [{ command: "refracto runs --branch user/lydia/dialog-buttons", reason: "See how it stands" }]
  }
}

/** What `refracto settings set` prints. */
export const ChangedSettings: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 9 },
    title: "Opened a pull request with the settings",
    items: [
      { name: "Ignore changes smaller than", detail: "0.1%" },
      { name: "Call a story flaky after", detail: "3 of 50 runs" },
      { name: "Block new accessibility issues", detail: "On" },
      { name: "#153", detail: "https://github.com/contoso/web-ui/pull/153" }
    ]
  }
}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 8 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 12 } } }
