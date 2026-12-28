import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"
import { drawSignIn, type SignInView } from "./drawSignIn.ts"
import { Terminal } from "./Terminal.tsx"

interface SignInProps extends Partial<SignInView> {
  terminal: TerminalType
}

const view: SignInView = {
  title: "Sign in",
  code: "WDJB-MJHT",
  page: "https://app.refracto.dev/terminal",
  link: "https://app.refracto.dev/terminal#WDJB-MJHT",
  isBrowserOpen: true,
  secondsLeft: 281,
  lifeSeconds: 300,
  tick: 2
}

/** Shows what `refracto login` and `refracto connect` print while it waits for the browser. */
function SignIn({ terminal, ...changes }: SignInProps) {
  return <Terminal text={drawSignIn({ ...view, ...changes }, terminal).join("\n")} terminal={terminal} />
}

const meta = {
  title: "Screens/SignIn",
  component: SignIn,
  args: { terminal: { ...fullTerminal, rows: 20 } }
} satisfies Meta<typeof SignIn>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const ConnectGitHub: Story = { args: { title: "Connect GitHub" } }

export const WithoutBrowser: Story = { args: { isBrowserOpen: false } }

export const AlmostExpired: Story = { args: { secondsLeft: 9 } }

export const Light: Story = { args: { terminal: { ...otherTerminals.light, rows: 20 } } }

export const OnlySixteenColors: Story = { args: { terminal: { ...otherTerminals.basicColors, rows: 20 } } }

export const NoColor: Story = { args: { terminal: { ...otherTerminals.noColor, rows: 20 } } }

export const OnlyLetters: Story = { args: { terminal: { ...otherTerminals.onlyLetters, rows: 20 } } }

export const NormalWindow: Story = { args: { terminal: otherTerminals.normal } }

export const NarrowWindow: Story = { args: { terminal: { ...otherTerminals.narrow, rows: 20 } } }

export const LowWindow: Story = { args: { terminal: { ...fullTerminal, rows: 14 } } }
