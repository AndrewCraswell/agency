import type { Meta, StoryObj } from "@storybook/react-vite"
import { exampleCounts, loadExampleStories } from "../fixtures/exampleRun.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import type { OpenStory } from "./drawResult.ts"
import { drawStatus, type StatusView } from "./drawStatus.ts"
import { Terminal } from "./Terminal.tsx"

interface StatusProps extends Partial<StatusView> {
  terminal: TerminalType
}

const view: StatusView = {
  origin: {
    title: "Refresh dialog and buttons",
    details: ["user/lydia/dialog-buttons", "Lydia Bauer"],
    age: "12 minutes ago"
  },
  counts: exampleCounts,
  stories: [],
  showAll: false,
  notes: [],
  next: [{ command: "refracto review", reason: "Go through them" }],
  listCommand: "refracto status --all"
}

/** Shows what `refracto status` prints in a terminal. */
function Status({ terminal, ...changes }: StatusProps) {
  return <Terminal text={drawStatus({ ...view, ...changes }, terminal)} terminal={terminal} />
}

const meta = {
  title: "Screens/Status",
  component: Status,
  args: { terminal: fullTerminal },
  loaders: async () => ({ stories: await loadExampleStories() }),
  render: (args, { loaded }) => {
    const stories: OpenStory[] = loaded.stories

    return <Status stories={stories} {...args} />
  }
} satisfies Meta<typeof Status>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const PicturesAsBlocks: Story = { args: { terminal: otherTerminals.blocks } }

export const Light: Story = { args: { terminal: otherTerminals.light } }

export const OnlySixteenColors: Story = { args: { terminal: otherTerminals.basicColors } }

export const NoColor: Story = { args: { terminal: otherTerminals.noColor } }

export const OnlyLetters: Story = { args: { terminal: otherTerminals.onlyLetters } }

export const NormalWindow: Story = { args: { terminal: otherTerminals.normal } }

export const NarrowWindow: Story = { args: { terminal: otherTerminals.narrow } }

export const NothingLeft: Story = {
  args: { counts: { approved: 8, unchanged: 310 }, stories: [], next: [] }
}
