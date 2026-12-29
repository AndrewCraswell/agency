import type { Meta, StoryObj } from "@storybook/react-vite"
import { exampleCounts, loadExampleStories } from "../fixtures/exampleRun.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import type { OpenStory } from "./drawResult.ts"
import { drawStatus, type StatusView } from "./drawStatus.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto status` prints in a terminal. */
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

const meta = {
  title: "Screens/Status",
  args: { terminal: fullTerminal },
  loaders: async () => ({ stories: await loadExampleStories() }),
  // Only the text goes to the terminal, since Storybook writes the properties of a component out, and pictures are large.
  render: ({ terminal, ...changes }, { loaded }) => {
    const stories: OpenStory[] = loaded.stories

    return <Terminal text={drawStatus({ ...view, stories, ...changes }, terminal)} terminal={terminal} />
  }
} satisfies Meta<StatusProps>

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

export const InTheDashboard: Story = {
  args: {
    notes: [
      "Review it in the dashboard: https://app.refracto.dev/projects/k3v9x2m7q4w8r1t6y5z0/runs/2026-03-02T10-00-00-5123-1Z"
    ],
    next: [
      {
        command: "refracto show button--in-a-form --run 2026-03-02T10-00-00-5123-1Z",
        reason: "See what changed"
      }
    ],
    listCommand: "refracto status --run 142 --all"
  }
}
