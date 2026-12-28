import type { Meta, StoryObj } from "@storybook/react-vite"
import { spyOn } from "storybook/test"
import {
  DEMO_TERMINAL,
  DEMO_TERMINAL_CODE,
  demoSignIn,
  refuse,
  refuseTerminal
} from "../../../../../demo/demoSignIn.ts"
import type { TerminalConnectionState, WaitingTerminal } from "../../../../review/terminalSignIn.ts"
import type { SignInAnswers } from "../../../../review/withoutSignIn.ts"
import { neverAnswers } from "../../../testing/sources.ts"
import { forgetCode } from "./keptCode.ts"
import { TerminalPage } from "./TerminalPage.tsx"

const meta = {
  title: "Pages/Terminal",
  component: TerminalPage,
  parameters: { url: `/terminal#${DEMO_TERMINAL_CODE}` },
  beforeEach: forgetCode
} satisfies Meta<typeof TerminalPage>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

type Answer = () => Promise<Response> | Response

/** Answers some addresses differently from the demo. */
const answering =
  (answers: Readonly<Record<string, Answer>>): SignInAnswers =>
  async (request) =>
    answers[new URL(request.url).pathname]?.() ?? demoSignIn(request)

const signedOut = { "/auth/account": () => refuse(401, "You’re signed out.") }

/** The terminal wants to connect GitHub. */
const connecting = { "/auth/terminal/code": () => Response.json({ ...DEMO_TERMINAL, connects: "github.com" }) }

const connectUrl = `/terminal?connect=github.com#${DEMO_TERMINAL_CODE}`

/** Someone who comes back from GitHub. */
const backFromGitHub = (connection: string) => `/terminal?connection=${connection}#${DEMO_TERMINAL_CODE}`

const connectionIs = (state: TerminalConnectionState) =>
  answering({ ...connecting, "/auth/terminal/connection/state": () => Response.json(state) })

const withoutCode = { url: "/terminal" }

const clickOn =
  (name: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name }))
  }

const typeCode =
  (code: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByLabelText("Letter 1 of 8"))
    await userEvent.keyboard(code)
  }

/** The countdown would show another second in every picture, so its first one lasts an hour. */
const stopCountdown = () => {
  const start = globalThis.setInterval
  spyOn(globalThis, "setInterval").mockImplementation((callback, delayMs, ...args) =>
    start(callback, delayMs === 1000 ? 3_600_000 : delayMs, ...args)
  )
}

export const CheckTheCode: Story = {}

export const Loading: Story = { parameters: { signIn: answering({ "/auth/terminal/code": neverAnswers }) } }

export const LongComputerName: Story = {
  parameters: {
    signIn: answering({
      "/auth/terminal/code": () =>
        Response.json({
          computer: "build-machine-of-the-design-systems-team-in-amsterdam",
          system: null,
          secondsLeft: 300,
          connects: null
        } satisfies WaitingTerminal)
    })
  }
}

export const SignedOut: Story = { parameters: { signIn: answering(signedOut) } }

export const LeavingForGitHub: Story = {
  parameters: { signIn: answering(signedOut) },
  play: async ({ canvas, userEvent }) => {
    const link = await canvas.findByRole("link", { name: "Sign in with GitHub" })
    // The story stays, although the link leads away.
    link.addEventListener("click", (event) => event.preventDefault())
    await userEvent.click(link)
  }
}

export const Interrupted: Story = {
  parameters: {
    url: `/terminal?problem=interrupted#${DEMO_TERMINAL_CODE}`,
    signIn: answering(signedOut)
  }
}

export const NoAccount: Story = {
  parameters: {
    url: `/terminal?problem=no-account#${DEMO_TERMINAL_CODE}`,
    signIn: answering(signedOut)
  }
}

export const SigningIn: Story = {
  parameters: { signIn: answering({ "/auth/terminal/answer": neverAnswers }) },
  play: async (context) => {
    await clickOn("Sign in")(context)
    await context.canvas.findByRole("heading", { name: "Signing in…" })
  }
}

export const SignedIn: Story = {
  play: async (context) => {
    await clickOn("Sign in")(context)
    await context.canvas.findByRole("heading", { name: "You’re signed in" })
  }
}

export const NoAnswer: Story = {
  parameters: { signIn: answering({ "/auth/terminal/answer": () => Response.error() }) },
  play: async (context) => {
    await clickOn("Sign in")(context)
    await context.canvas.findByText("Your terminal didn’t get your answer. Try again.")
  }
}

export const Canceled: Story = {
  play: async (context) => {
    await clickOn("Cancel")(context)
    await context.canvas.findByRole("heading", { name: "Your terminal isn’t signed in" })
  }
}

export const Expired: Story = {
  parameters: { signIn: answering({ "/auth/terminal/code": () => refuseTerminal(404, "wrongCode") }) }
}

export const Used: Story = {
  parameters: { signIn: answering({ "/auth/terminal/code": () => refuseTerminal(410, "used") }) }
}

export const StoppedWaiting: Story = {
  parameters: { signIn: answering({ "/auth/terminal/code": () => refuseTerminal(410, "stopped") }) }
}

export const NotWorking: Story = {
  parameters: { signIn: answering({ "/auth/terminal/code": () => refuse(503, "Sign-in isn’t working right now.") }) }
}

export const EnterCode: Story = { parameters: withoutCode, play: typeCode("wdj") }

export const TooFewLetters: Story = {
  parameters: withoutCode,
  play: async (context) => {
    await typeCode("wdj{Enter}")(context)
    await context.canvas.findByText("Enter all eight letters.")
  }
}

export const CheckingCode: Story = {
  parameters: { ...withoutCode, signIn: answering({ "/auth/terminal/code": neverAnswers }) },
  play: async (context) => {
    await typeCode("wdjbmjht")(context)
    await context.canvas.findByRole("button", { name: "Checking…" })
  }
}

export const WrongCode: Story = {
  parameters: withoutCode,
  play: async (context) => {
    await typeCode("wdjbmjhl")(context)
    await context.canvas.findByText("This code isn’t right.")
  }
}

export const TooManyTries: Story = {
  beforeEach: stopCountdown,
  parameters: {
    ...withoutCode,
    signIn: answering({ "/auth/terminal/code": () => refuseTerminal(429, "tooManyTries", { "retry-after": "42" }) })
  },
  play: async (context) => {
    await typeCode("wdjbmjhl")(context)
    await context.canvas.findByRole("button", { name: "Try again in 0:42" })
  }
}

export const ConnectGitHub: Story = { parameters: { url: connectUrl, signIn: answering(connecting) } }

export const OpeningGitHub: Story = {
  parameters: {
    url: connectUrl,
    signIn: answering({ ...connecting, "/auth/terminal/connection/leave": neverAnswers })
  },
  play: async (context) => {
    await clickOn("Connect GitHub")(context)
    await context.canvas.findByRole("button", { name: "Opening GitHub…" })
  }
}

export const ConnectingGitHub: Story = {
  parameters: {
    url: backFromGitHub("connecting"),
    signIn: connectionIs({ state: "connecting", account: null, problem: null })
  }
}

export const GitHubConnected: Story = {
  parameters: {
    url: backFromGitHub("connecting"),
    signIn: connectionIs({ state: "connected", account: "alexkim", problem: null })
  }
}

export const GitHubSaidNo: Story = {
  parameters: { url: backFromGitHub("declined"), signIn: answering(connecting) }
}

export const GitHubNotAnswering: Story = {
  parameters: {
    url: backFromGitHub("connecting"),
    signIn: connectionIs({ state: "waiting", account: null, problem: "unavailable" })
  }
}

export const TerminalOfSomeoneElse: Story = {
  parameters: {
    url: connectUrl,
    signIn: answering({ ...connecting, "/auth/terminal/connection/leave": () => refuseTerminal(403, "otherPerson") })
  },
  play: async (context) => {
    await clickOn("Connect GitHub")(context)
    await context.canvas.findByText(/^Your terminal is signed in as someone else/)
  }
}

export const GitHubCanceled: Story = {
  parameters: { url: connectUrl, signIn: answering(connecting) },
  play: async (context) => {
    await clickOn("Cancel")(context)
    await context.canvas.findByRole("heading", { name: "GitHub isn’t connected" })
  }
}

export const ConnectCodeExpired: Story = {
  parameters: {
    url: connectUrl,
    signIn: answering({ "/auth/terminal/code": () => refuseTerminal(404, "wrongCode") })
  }
}
