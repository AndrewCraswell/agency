import type { Meta, StoryObj } from "@storybook/react-vite"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import { drawDone, drawPerson, drawWelcome } from "./drawAccount.ts"
import { Terminal } from "./Terminal.tsx"

const terminal = { ...fullTerminal, rows: 8 }
const alex = { name: "Alex Kim", email: "alex@contoso.com" }

const meta = {
  title: "Screens/Account",
  component: Terminal,
  args: { terminal, text: "" }
} satisfies Meta<typeof Terminal>

export default meta

type Story = StoryObj<typeof meta>

export const Welcome: Story = { args: { text: drawWelcome({ ...alex, file: null }, terminal) } }

export const WelcomeInLight: Story = {
  args: {
    text: drawWelcome({ ...alex, file: null }, { ...otherTerminals.light, rows: 8 }),
    terminal: { ...otherTerminals.light, rows: 8 }
  }
}

export const NoStoreForPasswords: Story = {
  args: { text: drawWelcome({ ...alex, file: "/home/alex/.config/refracto/sign-in.json" }, terminal) }
}

export const WhoAmI: Story = {
  args: { text: drawPerson({ ...alex, dashboard: "app.refracto.dev", accounts: [] }, terminal) }
}

export const WhoAmIWithGitHub: Story = {
  args: { text: drawPerson({ ...alex, dashboard: "app.refracto.dev", accounts: ["alexkim at github.com"] }, terminal) }
}

export const WhoAmIWithExpiredGitHub: Story = {
  args: {
    text: drawPerson({ ...alex, dashboard: "app.refracto.dev", accounts: ["alexkim at github.com, expired"] }, terminal)
  }
}

export const GitHubConnected: Story = { args: { text: drawDone("GitHub is connected as alexkim", null, terminal) } }

export const GitHubDisconnected: Story = {
  args: {
    text: drawDone("GitHub is disconnected", "This also counts for your browser and your other terminals.", terminal)
  }
}

export const SignedOut: Story = { args: { text: drawDone("You're signed out", null, terminal) } }

export const SignedOutWithoutAnswer: Story = {
  args: {
    text: drawDone(
      "You're signed out",
      "The dashboard didn't answer, so it doesn't know yet. This computer has forgotten your sign-in.",
      terminal
    )
  }
}
