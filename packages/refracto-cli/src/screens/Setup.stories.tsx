import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawSetup, type SetupPart, type SetupView } from "./drawSetup.ts"
import { Terminal } from "./Terminal.tsx"

interface SetupProps extends Partial<SetupView> {
  terminal: TerminalType
}

const packages: SetupPart = {
  label: "Packages",
  values: [
    "@better-apps/refracto",
    "@better-apps/refracto-cli",
    "@better-apps/refracto-container",
    "playwright@~1.62.0"
  ],
  state: "planned"
}

const settings: SetupPart = { label: "Settings", values: ["apps/web/refracto.config.ts"], state: "planned" }
const workflow: SetupPart = { label: "Workflow", values: [".github/workflows/refracto.yml"], state: "planned" }

const view: SetupView = {
  name: "apps/web",
  step: "ask",
  parts: [packages, settings, workflow],
  note: null,
  next: [
    { command: "cd apps/web", reason: "Go to the project" },
    { command: "pnpm exec refracto run", reason: "Take the first pictures" },
    { command: "pnpm exec refracto open", reason: "Look at them and approve them" }
  ],
  tick: 2
}

const done: Partial<SetupView> = {
  step: "done",
  parts: view.parts.map((part) => ({ ...part, state: "added" }))
}

/** Shows what `refracto init` adds to a repository. */
function Setup({ terminal, ...changes }: SetupProps) {
  return <Terminal text={drawSetup({ ...view, ...changes }, terminal).join("\n")} terminal={terminal} />
}

const meta = {
  title: "Screens/Setup",
  component: Setup,
  args: { terminal: { ...fullTerminal, rows: 14 } }
} satisfies Meta<typeof Setup>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Adding: Story = {
  args: { step: "adding", parts: [{ ...packages, state: "adding" }, settings, workflow] }
}

export const Done: Story = { args: done }

export const SomeThere: Story = {
  args: {
    parts: [{ ...packages, values: packages.values.slice(0, -1) }, settings, { ...workflow, state: "there" }],
    note: "Refracto needs Playwright 1.62, and this project has ^1.50.0. Change it before the first run."
  }
}

export const EverythingThere: Story = {
  args: { step: "done", parts: view.parts.map((part) => ({ ...part, state: "there" })) }
}

export const Light: Story = { args: { ...done, terminal: { ...otherTerminals.light, rows: 14 } } }

export const OnlyLetters: Story = { args: { ...done, terminal: { ...otherTerminals.onlyLetters, rows: 14 } } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 18 } } }
