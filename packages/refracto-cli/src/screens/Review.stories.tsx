import type { Meta, StoryObj } from "@storybook/react-vite"
import { exampleReview, loadExampleSteps, type ExampleSteps } from "../fixtures/exampleReview.ts"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawReview, type ReviewView } from "./drawReview.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto review` asks in a terminal. */
interface ReviewProps extends Partial<Omit<ReviewView, "step">> {
  terminal: TerminalType
  /** Which of the examples it asks about. */
  step: keyof ExampleSteps
}

const meta = {
  title: "Screens/Review",
  args: { terminal: { ...fullTerminal, rows: 30 }, step: "changed" },
  loaders: async () => ({ steps: await loadExampleSteps() }),
  // Only the text goes to the terminal, since Storybook writes the properties of a component out, and pictures are large.
  render: ({ terminal, step, ...changes }, { loaded }) => {
    const steps: ExampleSteps = loaded.steps
    const text = drawReview({ ...exampleReview, ...changes, step: steps[step] }, terminal)

    return <Terminal text={text} terminal={terminal} />
  }
} satisfies Meta<ReviewProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Difference: Story = { args: { showsDifference: true } }

export const PicturesAsBlocks: Story = { args: { terminal: { ...otherTerminals.blocks, rows: 30 } } }

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 30 } } }

export const OnlySixteenColors: Story = { args: { terminal: otherTerminals.basicColors } }

export const NoColor: Story = { args: { terminal: otherTerminals.noColor } }

export const OnlyLetters: Story = { args: { terminal: otherTerminals.onlyLetters } }

export const NormalWindow: Story = { args: { terminal: otherTerminals.normal } }

export const NarrowWindow: Story = { args: { terminal: otherTerminals.narrow } }

export const OtherKeys: Story = { args: { terminal: otherTerminals.narrow, offer: "more" } }

export const LowWindow: Story = { args: { terminal: { ...otherTerminals.normal, rows: 12 } } }

export const VeryLowWindow: Story = { args: { step: "removed", terminal: { ...otherTerminals.narrow, rows: 14 } } }

export const NoImageViewer: Story = {
  args: {
    problem: "No image viewer opened. The pictures are in .refracto/cache/pictures/dialog--with-a-form/light-desktop."
  }
}

export const NewStory: Story = { args: { step: "new" } }

export const RemovedStory: Story = { args: { step: "removed" } }

export const LargePicture: Story = { args: { step: "large" } }

export const AreasFarApart: Story = { args: { step: "farApart" } }

export const DecidedBefore: Story = { args: { position: 2 } }

export const ManySteps: Story = {
  args: {
    position: 150,
    decisions: [
      ...Array.from({ length: 150 }, (_decision, index) => (index % 40 === 7 ? "rejected" : "approved")),
      ...Array.from({ length: 90 }, () => null)
    ]
  }
}

export const Issues: Story = { args: { step: "issues", terminal: fullTerminal } }

export const IssuesInNormalWindow: Story = { args: { step: "issues", terminal: otherTerminals.normal } }

export const LaterIssues: Story = { args: { step: "issues", firstLine: 3, terminal: otherTerminals.normal } }

export const IssuesInNarrowWindow: Story = { args: { step: "issues", terminal: otherTerminals.narrow } }

export const IssuesWithoutColor: Story = { args: { step: "issues", terminal: otherTerminals.noColor } }

export const ReasonsToIgnore: Story = { args: { step: "issues", offer: "reasons", terminal: fullTerminal } }

export const LongIssues: Story = { args: { step: "longIssues", terminal: otherTerminals.normal } }

export const LongIssuesInSmallestWindow: Story = { args: { step: "longIssues", terminal: otherTerminals.smallest } }

export const RestOfAnIssue: Story = {
  args: { step: "longIssues", firstLine: 3, terminal: otherTerminals.smallest }
}

export const ReasonsInSmallestWindow: Story = {
  args: { step: "issues", offer: "reasons", terminal: otherTerminals.smallest }
}

export const LongNamesInSmallestWindow: Story = { args: { step: "long", terminal: otherTerminals.smallest } }

export const SameAsBeforeUpgrade: Story = { args: { step: "matching", position: 11 } }

export const SameAsBeforeUpgradeInSmallestWindow: Story = {
  args: { step: "matching", position: 11, terminal: otherTerminals.smallest }
}
