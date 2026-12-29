import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawStoryIssues, type StoryIssuesView } from "./drawStoryIssues.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto accessibility <story>` prints in a terminal. */
interface StoryIssuesProps extends Partial<StoryIssuesView> {
  terminal: TerminalType
}

const gray = { ratio: 3.79, required: "4.5:1", foreground: "#808080", background: "#ffffff" }

const view: StoryIssuesView = {
  story: "button--in-a-form",
  file: "src/Button/Button.stories.tsx",
  age: "12 minutes ago",
  problem: null,
  empty: "No accessibility issues",
  issues: [
    {
      title: "Buttons without a name",
      rule: "button-name",
      standard: "4.1.2 A",
      impact: "critical",
      state: "new",
      reason: "",
      onlyIn: null,
      elements: [
        {
          html: '<button class="icon"><svg></svg></button>',
          message: "Element does not have inner text that is visible to screen readers",
          contrast: null
        }
      ]
    },
    {
      title: "Text that is hard to read",
      rule: "color-contrast",
      standard: "1.4.3 AA",
      impact: "serious",
      state: "new",
      reason: "",
      onlyIn: "light-desktop, light-mobile",
      elements: [
        { html: '<span class="hint">Optional</span>', message: "", contrast: gray },
        { html: '<span class="hint">Up to 80 characters</span>', message: "", contrast: gray }
      ]
    },
    {
      title: "Headings that skip a level",
      rule: "heading-order",
      standard: null,
      impact: "moderate",
      state: "ignored",
      reason: "The page around it has the level in between",
      onlyIn: null,
      elements: [{ html: "<h4>Contact</h4>", message: "Heading order invalid", contrast: null }]
    }
  ],
  next: [
    { command: 'refracto ignore button--in-a-form --reason "Fix is planned"', reason: "" },
    { command: "refracto show button--in-a-form", reason: "See the picture" }
  ]
}

const meta = {
  title: "Screens/Story issues",
  args: { terminal: { ...fullTerminal, rows: 30 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawStoryIssues({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<StoryIssuesProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const NoColor: Story = { args: { terminal: { ...otherTerminals.noColor, rows: 30 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 44 } } }

export const NoIssues: Story = {
  args: { terminal: { ...fullTerminal, rows: 12 }, issues: [], next: view.next.slice(1) }
}

export const CheckFailed: Story = {
  args: {
    terminal: { ...fullTerminal, rows: 12 },
    issues: [],
    problem: "The story failed, so nothing checked it.",
    next: view.next.slice(1)
  }
}
