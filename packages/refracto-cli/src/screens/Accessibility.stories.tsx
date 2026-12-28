import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawProblems, type ProblemsView } from "./drawProblems.ts"
import { Terminal } from "./Terminal.tsx"

/** Shows what `refracto accessibility` prints in a terminal. */
interface AccessibilityProps extends Partial<ProblemsView> {
  terminal: TerminalType
}

const names = {
  rule: "button-name",
  title: "Buttons without a name",
  impact: "critical",
  standard: "WCAG 4.1.2 A",
  need: "Buttons must have discernible text",
  places: [
    { story: "dialog--with-close", html: '<button class="close"></button>', result: "" },
    { story: "menu--nested", html: '<button aria-haspopup="menu"></button>', result: "" }
  ]
}

const contrast = {
  rule: "color-contrast",
  title: "Text that is hard to read",
  impact: "serious",
  standard: "WCAG 1.4.3 AA",
  need: "Needs 4.5:1 or more",
  places: [
    { story: "button--subtle", html: '<span class="hint">Optional</span>', result: "3.79:1" },
    { story: "input--with-hint", html: '<span class="hint">Up to 80 characters</span>', result: "3.79:1" },
    { story: "table--empty", html: "<p>Nothing here yet</p>", result: "2.85:1" },
    { story: "card--disabled", html: "<p>Not available</p>", result: "2.32:1" },
    { story: "tabs--vertical", html: '<button role="tab">Billing</button>', result: "4.1:1" }
  ]
}

const view: ProblemsView = {
  project: "Contoso web UI",
  problems: [
    names,
    contrast,
    {
      rule: "heading-order",
      title: "Headings that skip a level",
      impact: "moderate",
      standard: "Best practice",
      need: "Heading levels should only increase by one",
      places: [{ story: "page--settings", html: "<h4>Notifications</h4>", result: "" }]
    }
  ],
  showsEveryPlace: false,
  waiting: "3 new issues in “Refresh dialog and buttons” wait for a review.",
  next: [
    { command: "refracto accessibility --rule button-name", reason: "" },
    {
      command: "refracto accessibility button--in-a-form --run 2026-03-02T10-00-00-5123-1Z",
      reason: ""
    }
  ]
}

const meta = {
  title: "Screens/Accessibility",
  args: { terminal: { ...fullTerminal, rows: 26 } },
  render: ({ terminal, ...changes }) => (
    <Terminal text={drawProblems({ ...view, ...changes }, terminal)} terminal={terminal} />
  )
} satisfies Meta<AccessibilityProps>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 26 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 26 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 34 } } }

export const OneRule: Story = { args: { problems: [contrast], showsEveryPlace: true, waiting: "", next: [] } }

export const NoIssues: Story = {
  args: { terminal: { ...fullTerminal, rows: 12 }, problems: [], waiting: "", next: [] }
}
