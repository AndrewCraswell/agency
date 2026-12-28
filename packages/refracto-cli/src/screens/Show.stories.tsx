import type { Meta, StoryObj } from "@storybook/react-vite"
import { loadExampleStoryViews, type ExampleStories } from "../fixtures/exampleStory.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawStory, type StoryView } from "./drawStory.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto show` prints in a terminal. */
interface ShowProps extends Partial<StoryView> {
  terminal: TerminalType
  /** Which of the examples it shows. */
  story: keyof ExampleStories
}

const meta = {
  title: "Screens/Show",
  args: { terminal: fullTerminal, story: "changed" },
  loaders: async () => ({ stories: await loadExampleStoryViews() }),
  // Only the text goes to the terminal, since Storybook writes the properties of a component out, and pictures are large.
  render: ({ terminal, story, ...changes }, { loaded }) => {
    const stories: ExampleStories = loaded.stories
    const text = drawStory({ ...stories[story], ...changes }, terminal)

    return <Terminal text={text} terminal={terminal} />
  }
} satisfies Meta<ShowProps>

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

export const SmallestWindow: Story = { args: { terminal: otherTerminals.smallest } }

export const LargePicture: Story = { args: { story: "large" } }

export const AreasFarApart: Story = { args: { story: "farApart" } }

export const LastArea: Story = { args: { story: "farApart", area: 2 } }

export const LargePictureAsBlocks: Story = { args: { story: "farApart", terminal: otherTerminals.blocks } }

export const LargePictureInNormalWindow: Story = { args: { story: "farApart", terminal: otherTerminals.normal } }

export const LargePictureInNarrowWindow: Story = { args: { story: "farApart", terminal: otherTerminals.narrow } }

export const NewStory: Story = { args: { story: "new" } }

export const RemovedStory: Story = { args: { story: "removed" } }

export const FailedTest: Story = { args: { story: "failed" } }

export const FailedTestWithoutColor: Story = { args: { story: "failed", terminal: otherTerminals.noColor } }

export const FailedTestInNarrowWindow: Story = { args: { story: "failed", terminal: otherTerminals.narrow } }

export const Issues: Story = { args: { story: "issues" } }

export const IssuesInNarrowWindow: Story = { args: { story: "issues", terminal: otherTerminals.narrow } }

export const IssuesWithoutColor: Story = { args: { story: "issues", terminal: otherTerminals.noColor } }

export const Everything: Story = { args: { story: "long", terminal: { ...fullTerminal, rows: 60 } } }

export const Unchanged: Story = { args: { story: "unchanged" } }

export const Approved: Story = { args: { story: "approved" } }

/** Nobody can decide on a run of the dashboard here, so it says where the story is. */
export const InTheDashboard: Story = {
  args: {
    toDecide: { image: false, violations: false },
    canOpen: false,
    options: " --run 142",
    address:
      "https://app.refracto.dev/projects/k3v9x2m7q4w8r1t6y5z0/runs/2026-03-02T10-00-00-5123-1Z/dialog--with-a-form"
  }
}
