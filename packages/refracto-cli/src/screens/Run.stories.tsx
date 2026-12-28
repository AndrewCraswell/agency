import type { Meta, StoryObj } from "@storybook/react-vite"
import { exampleCounts, loadExampleStories } from "../fixtures/exampleRun.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import type { OpenStory } from "./drawResult.ts"
import { countStoriesInStrip, drawProgress, drawRunHeading, type ProgressView } from "./drawRun.ts"
import { Terminal } from "./Terminal.tsx"

interface RunProps extends Partial<ProgressView> {
  terminal: TerminalType
}

const origin = { project: "Contoso web UI", branch: "user/lydia/dialog-buttons" }

const view: ProgressView = {
  done: [
    { text: "Built the Storybook", ms: 18_000 },
    { text: `Found ${exampleCounts.unchanged + 8} stories in 4 modes`, ms: 1000 }
  ],
  now: "Taking pictures",
  captures: { done: 412, total: 760, msLeft: 14_000 },
  stories: [],
  tick: 2
}

/** Shows what `refracto run` prints in a terminal while it works. */
function Run({ terminal, ...changes }: RunProps) {
  const progress = { ...view, ...changes }
  const stories = progress.stories.slice(0, countStoriesInStrip(terminal))
  const lines = drawProgress({ ...progress, stories }, terminal)

  return <Terminal text={[drawRunHeading(origin, terminal), ...lines].join("\n")} terminal={terminal} />
}

const meta = {
  title: "Screens/Run",
  component: Run,
  args: { terminal: { ...fullTerminal, rows: 24 } },
  loaders: async () => ({ stories: await loadExampleStories() }),
  render: (args, { loaded }) => {
    const stories: OpenStory[] = loaded.stories

    return <Run stories={stories.map(({ states, ...story }) => ({ ...story, state: states[0]! }))} {...args} />
  }
} satisfies Meta<typeof Run>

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

export const Building: Story = {
  args: { done: [], now: "Building the Storybook", captures: null, stories: [] }
}
