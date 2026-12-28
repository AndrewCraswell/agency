import type { Meta, StoryObj } from "@storybook/react-vite"
import { loadExampleStoryViews } from "../fixtures/exampleStory.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawComponent, type ComponentView } from "./drawComponent.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto components show` prints in a terminal. */
interface ComponentProps {
  terminal: TerminalType
}

const view: Omit<ComponentView, "pictures"> = {
  name: "Dialog",
  kind: "Overlays",
  marks: [{ label: "Needs a review", tone: "changed" }],
  stories: [
    { name: "dialog--with-a-form", details: ["3 pictures"] },
    { name: "dialog--with-close", details: ["3 pictures"], marks: [{ label: "Flaky", tone: "dim" }] },
    { name: "dialog--full-screen", details: ["2 pictures"] }
  ],
  changes: [
    { name: "Larger titles", details: ["Lydia Bauer", "3 days ago"] },
    { name: "Round corners on cards", details: ["Mona Kane", "20 days ago"] }
  ],
  next: [{ command: "refracto show dialog--with-a-form --run 142", reason: "See what waits for a review" }]
}

const meta = {
  title: "Screens/Component",
  args: { terminal: { ...fullTerminal, rows: 32 } },
  loaders: async () => ({ stories: await loadExampleStoryViews() }),
  render: ({ terminal }, { loaded }) => {
    const { changed, issues } = loaded.stories

    const pictures = [
      { label: "With a form", picture: changed.before },
      { label: "With close", picture: changed.after },
      { label: "Full screen", picture: issues.after }
    ].filter((shown) => shown.picture !== null)

    return <Terminal text={drawComponent({ ...view, pictures }, terminal)} terminal={terminal} />
  }
} satisfies Meta<ComponentProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const PicturesAsBlocks: Story = { args: { terminal: { ...otherTerminals.blocks, rows: 32 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 40 } } }
