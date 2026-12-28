import type { Meta, StoryObj } from "@storybook/react-vite"
import { spyOn } from "storybook/test"
import { DEMO_CODE, demoSignIn, refuse } from "../../../../../demo/demoSignIn.ts"
import type { SignInAnswers } from "../../../../review/withoutSignIn.ts"
import { neverAnswers } from "../../../testing/sources.ts"
import { SignInPage } from "./SignInPage.tsx"

const meta = {
  title: "Pages/SignIn",
  component: SignInPage,
  parameters: { url: "/sign-in" }
} satisfies Meta<typeof SignInPage>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

/** Answers one address differently from the demo. */
const answering =
  (address: string, answer: () => Promise<Response> | Response): SignInAnswers =>
  async (request) =>
    new URL(request.url).pathname === address ? answer() : demoSignIn(request)

const sendCode: Play = async ({ canvas, userEvent }) => {
  await userEvent.type(await canvas.findByLabelText("Email address"), "alex@contoso.com{Enter}")
}

const waitForCode: Play = async (context) => {
  await sendCode(context)
  await context.canvas.findByRole("heading", { name: "Check your email" })
}

const enterCode =
  (code: string): Play =>
  async (context) => {
    await waitForCode(context)
    await context.userEvent.keyboard(code)
  }

/** The countdown would show another second in every picture, so its first one lasts an hour. */
const stopCountdown = () => {
  const start = globalThis.setInterval
  spyOn(globalThis, "setInterval").mockImplementation((callback, delayMs, ...args) =>
    start(callback, delayMs === 1000 ? 3_600_000 : delayMs, ...args)
  )
}

const NO_ACCOUNT = "There’s no account for this email address. Ask your organization’s admin to invite you."

const byEmail = { url: "/sign-in?by=email" }

export const SignedOut: Story = {}

export const OnlyGitHub: Story = {
  parameters: { signIn: answering("/auth/ways", () => Response.json(["github"])) }
}

export const LoadingWays: Story = { parameters: { signIn: answering("/auth/ways", neverAnswers) } }

export const LeavingForGoogle: Story = {
  play: async ({ canvas, userEvent }) => {
    const link = await canvas.findByRole("link", { name: "Sign in with Google" })
    // The story stays, although the link leads away.
    link.addEventListener("click", (event) => event.preventDefault())
    await userEvent.click(link)
  }
}

export const Interrupted: Story = { parameters: { url: "/sign-in?problem=interrupted" } }

export const NoAccount: Story = { parameters: { url: "/sign-in?problem=no-account" } }

export const NotWorking: Story = { parameters: { url: "/sign-in?problem=unavailable" } }

export const WithEmail: Story = { parameters: byEmail }

export const NoEmailAddress: Story = {
  parameters: byEmail,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText("Email address"), "alex{Enter}")
    await canvas.findByText("Enter a valid email address.")
  }
}

export const NoAccountForEmail: Story = {
  parameters: { ...byEmail, signIn: answering("/auth/code", () => refuse(403, NO_ACCOUNT)) },
  play: async (context) => {
    await sendCode(context)
    await context.canvas.findByText(NO_ACCOUNT)
  }
}

export const SendingCode: Story = {
  parameters: { ...byEmail, signIn: answering("/auth/code", neverAnswers) },
  play: async (context) => {
    await sendCode(context)
    await context.canvas.findByRole("button", { name: "Sending…" })
  }
}

export const CodeNotSent: Story = {
  parameters: { ...byEmail, signIn: answering("/auth/code", () => Response.error()) },
  play: async (context) => {
    await sendCode(context)
    await context.canvas.findByText("The code wasn’t sent.")
  }
}

export const EnterCode: Story = { parameters: byEmail, play: enterCode("418") }

export const TooFewDigits: Story = {
  parameters: byEmail,
  play: async (context) => {
    await enterCode("418{Enter}")(context)
    await context.canvas.findByText("Enter all six digits.")
  }
}

export const CheckingCode: Story = {
  parameters: { ...byEmail, signIn: answering("/auth/session", neverAnswers) },
  play: async (context) => {
    await enterCode(DEMO_CODE)(context)
    await context.canvas.findByRole("button", { name: "Signing in…" })
  }
}

export const WrongCode: Story = {
  parameters: byEmail,
  play: async (context) => {
    await enterCode("418999")(context)
    await context.canvas.findByText("This code isn’t right. Check the email.")
  }
}

export const OldCode: Story = {
  parameters: {
    ...byEmail,
    signIn: answering("/auth/session", () => refuse(410, "This code has expired. Get a new one."))
  },
  play: async (context) => {
    await enterCode(DEMO_CODE)(context)
    await context.canvas.findByRole("button", { name: "Send a new code" })
  }
}

export const NewCodeSent: Story = {
  beforeEach: stopCountdown,
  parameters: byEmail,
  play: async (context) => {
    await waitForCode(context)
    await context.userEvent.click(context.canvas.getByRole("button", { name: "Send a new code" }))
    await context.canvas.findByText("New code sent.")
  }
}

export const TooManyTries: Story = {
  beforeEach: stopCountdown,
  parameters: { ...byEmail, signIn: answering("/auth/session", () => refuse(429, "Wait a minute, then try again.")) },
  play: async (context) => {
    await enterCode(DEMO_CODE)(context)
    await context.canvas.findByText("Wait a minute, then try again.")
  }
}

export const ConfirmEmail: Story = { parameters: { url: "/sign-in?confirm=email" } }

export const ConnectGitHub: Story = { parameters: { url: "/sign-in?connect=github.com" } }

export const ConnectGitHubDeclined: Story = {
  parameters: { url: "/sign-in?connect=github.com&connection=declined" }
}

export const OpeningGitHub: Story = {
  ...ConnectGitHub,
  play: async ({ canvas, userEvent }) => {
    const link = await canvas.findByRole("link", { name: "Continue to GitHub" })
    // The story stays, although the link leads away.
    link.addEventListener("click", (event) => event.preventDefault())
    await userEvent.click(link)
  }
}
