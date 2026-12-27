import type { Meta, StoryObj } from "@storybook/react-vite"
import { demoSignIn, refuse } from "../../../../../demo/demoSignIn.ts"
import type { NewCompanyOptions } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import type { SignInAnswers } from "../../../../review/withoutSignIn.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { NewCompanyPage } from "./NewCompanyPage.tsx"

const meta = {
  title: "Pages/NewCompany",
  component: NewCompanyPage,
  parameters: { url: "/companies/new" }
} satisfies Meta<typeof NewCompanyPage>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

const TO_JOIN: NewCompanyOptions = {
  invitation: null,
  companies: [
    { id: "air", name: "Contoso Air", peopleCount: 42 },
    { id: "retail", name: "Contoso Retail", peopleCount: 118 }
  ]
}

const withSource = (source: Partial<ReviewSource>) => ({ source: () => source })

const withCompanies = (source: Partial<ReviewSource> = {}) =>
  withSource({ loadNewCompanyOptions: async () => TO_JOIN, ...source })

const staysSignedIn: SignInAnswers = async (request) =>
  new URL(request.url).pathname === "/auth/sign-out" ? refuse(503, "Sign-in isn’t working.") : demoSignIn(request)

const saveContoso: Play = async ({ canvas, userEvent }) => {
  await userEvent.type(await canvas.findByLabelText("Company or team name"), "Contoso{Enter}")
}

const click =
  (name: string, next: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name }))
    await canvas.findByText(next)
  }

export const SetUp: Story = {}

export const Loading: Story = { parameters: withSource({ loadNewCompanyOptions: neverAnswers }) }

export const Unavailable: Story = { parameters: withSource({ loadNewCompanyOptions: failsToAnswer }) }

export const NoName: Story = { play: click("Continue", "Enter a name.") }

export const Saving: Story = {
  parameters: withSource({ createCompany: neverAnswers }),
  play: async (context) => {
    await saveContoso(context)
    await context.canvas.findByRole("button", { name: "Saving…" })
  }
}

export const NotSaved: Story = {
  parameters: withSource({ createCompany: failsToAnswer }),
  play: async (context) => {
    await saveContoso(context)
    await context.canvas.findByText("Contoso wasn’t saved.")
  }
}

export const StillSignedIn: Story = {
  parameters: { signIn: staysSignedIn },
  play: click("Use another account", "You’re still signed in. Try again.")
}

export const WhereDoYouWork: Story = { parameters: withCompanies() }

export const AnotherCompany: Story = {
  parameters: withCompanies(),
  play: click("Set up another company", "Join a company instead")
}

export const NotJoined: Story = {
  parameters: withCompanies({ joinCompany: failsToAnswer }),
  play: click("Join", "You didn’t join Contoso Air.")
}

export const Invited: Story = { parameters: { url: "/companies/new?invitation=contoso" } }

export const InvitationNotAccepted: Story = {
  parameters: { url: "/companies/new?invitation=contoso", ...withSource({ acceptInvitation: failsToAnswer }) },
  play: click("Join Contoso", "You didn’t join Contoso.")
}

export const InvitationForSomeoneElse: Story = { parameters: { url: "/companies/new?invitation=fabrikam" } }

export const InvitationExpired: Story = { parameters: { url: "/companies/new?invitation=old" } }

export const JoiningNotAvailable: Story = {
  parameters: withSource({ loadNewCompanyOptions: async () => notImplemented("joiningCompanies") })
}
