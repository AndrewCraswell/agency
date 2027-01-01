import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { captureQuestion, drawChoice, type ChoiceView } from "./drawSetup.ts"
import { Terminal } from "./Terminal.tsx"

interface ChooseStorybookProps extends ChoiceView {
  terminal: TerminalType
}

const many = Array.from({ length: 120 }, (_folder, index) => `packages/library-${String(index + 1).padStart(3, "0")}`)

/** Shows the question of `refracto init` in a repository with several Storybooks. */
function ChooseStorybook({ terminal, ...view }: ChooseStorybookProps) {
  return <Terminal text={drawChoice(view, terminal).join("\n")} terminal={terminal} />
}

const meta = {
  title: "Screens/ChooseStorybook",
  component: ChooseStorybook,
  args: {
    question: "Which Storybook?",
    choices: ["apps/admin", "apps/web", "packages/design-system"],
    chosen: 1,
    terminal: { ...fullTerminal, rows: 14 }
  }
} satisfies Meta<typeof ChooseStorybook>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Many: Story = { args: { choices: many, chosen: 57, terminal: { ...fullTerminal, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 14 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 14 } } }

export const Capture: Story = { args: { ...captureQuestion, chosen: 0 } }
