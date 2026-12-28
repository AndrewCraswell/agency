import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawPictureList, type PictureKind, type PictureListView } from "./drawPictureList.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto pictures` prints in a terminal. */
interface PicturesProps extends Partial<PictureListView> {
  terminal: TerminalType
}

const everyKind: readonly PictureKind[] = ["before", "after", "difference"]

const view: PictureListView = {
  origin: {
    title: "Refresh dialog and buttons",
    details: ["user/lydia/dialog-buttons", "Lydia Bauer"],
    age: "12 minutes ago"
  },
  pictures: [
    { story: "button--primary", mode: "light-desktop", kinds: everyKind },
    { story: "button--primary", mode: "dark-desktop", kinds: everyKind },
    { story: "input--error", mode: "light-desktop", kinds: everyKind },
    { story: "card--with-image", mode: "light-desktop", kinds: ["after"] },
    { story: "banner--old", mode: "light-desktop", kinds: ["before"] }
  ],
  summary: "11 pictures in .refracto/cache/run-2026-03-02T10-00-00-5123-1Z",
  next: [{ command: "refracto show button--primary --run 142", reason: "See one story" }]
}

const meta = {
  title: "Screens/Pictures",
  args: { terminal: { ...fullTerminal, rows: 20 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawPictureList({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<PicturesProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 30 } } }

/** A run can have more pictures than the window has lines. */
export const ManyPictures: Story = {
  args: {
    terminal: otherTerminals.normal,
    pictures: Array.from({ length: 40 }, (_, index) => ({
      story: `icon--size-${index + 1}`,
      mode: "light-desktop",
      kinds: everyKind
    })),
    summary: "120 pictures in .refracto/cache/run-2026-03-02T10-00-00-5123-1Z"
  }
}

export const NothingChanged: Story = {
  args: {
    pictures: [],
    summary: "",
    next: [{ command: "refracto pictures --run 142 --all", reason: "Get those of every story" }]
  }
}
