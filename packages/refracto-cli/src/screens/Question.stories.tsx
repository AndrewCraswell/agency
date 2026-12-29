import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawQuestion, type QuestionView } from "./drawQuestion.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what a command asks before something that nobody can undo. */
interface QuestionProps extends QuestionView {
  terminal: TerminalType
}

const meta = {
  title: "Screens/Question",
  args: {
    terminal: { ...fullTerminal, rows: 9 },
    title: "Remove Lydia Bauer (lydia@contoso.com) from Contoso?",
    detail:
      "Lydia Bauer can't open its projects anymore, and leaves its teams. What Lydia Bauer approved stays approved.",
    action: "Remove"
  },
  render: ({ terminal, ...question }) => (
    <Terminal text={drawQuestion(question, terminal).join("\n")} terminal={terminal} />
  )
} satisfies Meta<QuestionProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const DeleteTeam: Story = {
  args: {
    title: "Delete the team Design from Contoso?",
    detail: "After that, only admins can open Icons.",
    action: "Delete"
  }
}

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 9 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 14 } } }
