import type { Meta, StoryObj } from "@storybook/react-vite"
import { demoSignIn, refuse } from "../../../../../demo/demoSignIn.ts"
import type { NewOrganizationOptions } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import type { SignInAnswers } from "../../../../review/withoutSignIn.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { NewOrganizationPage } from "./NewOrganizationPage.tsx"

const meta = {
  title: "Pages/NewOrganization",
  component: NewOrganizationPage,
  parameters: { url: "/organizations/new" }
} satisfies Meta<typeof NewOrganizationPage>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

const TO_JOIN: NewOrganizationOptions = {
  invitation: null,
  organizations: [
    { id: "air", name: "Contoso Air", peopleCount: 42 },
    { id: "retail", name: "Contoso Retail", peopleCount: 118 }
  ]
}

const withSource = (source: Partial<ReviewSource>) => ({ source: () => source })

const withOrganizations = (source: Partial<ReviewSource> = {}) =>
  withSource({ loadNewOrganizationOptions: async () => TO_JOIN, ...source })

const staysSignedIn: SignInAnswers = async (request) =>
  new URL(request.url).pathname === "/auth/sign-out" ? refuse(503, "Sign-in isn’t working.") : demoSignIn(request)

const saveContoso: Play = async ({ canvas, userEvent }) => {
  await userEvent.type(await canvas.findByLabelText("Organization or team name"), "Contoso{Enter}")
}

const click =
  (name: string, next: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name }))
    await canvas.findByText(next)
  }

export const SetUp: Story = {}

export const Loading: Story = { parameters: withSource({ loadNewOrganizationOptions: neverAnswers }) }

export const Unavailable: Story = { parameters: withSource({ loadNewOrganizationOptions: failsToAnswer }) }

export const NoName: Story = { play: click("Continue", "Enter a name.") }

export const Saving: Story = {
  parameters: withSource({ createOrganization: neverAnswers }),
  play: async (context) => {
    await saveContoso(context)
    await context.canvas.findByRole("button", { name: "Saving…" })
  }
}

export const NotSaved: Story = {
  parameters: withSource({ createOrganization: failsToAnswer }),
  play: async (context) => {
    await saveContoso(context)
    await context.canvas.findByText("Contoso wasn’t saved.")
  }
}

export const StillSignedIn: Story = {
  parameters: { signIn: staysSignedIn },
  play: click("Use another account", "You’re still signed in. Try again.")
}

export const WhereDoYouWork: Story = { parameters: withOrganizations() }

export const AnotherOrganization: Story = {
  parameters: withOrganizations(),
  play: click("Set up another organization", "Join an organization instead")
}

export const NotJoined: Story = {
  parameters: withOrganizations({ joinOrganization: failsToAnswer }),
  play: click("Join", "You didn’t join Contoso Air.")
}

export const Invited: Story = { parameters: { url: "/organizations/new?invitation=contoso" } }

export const InvitationNotAccepted: Story = {
  parameters: { url: "/organizations/new?invitation=contoso", ...withSource({ acceptInvitation: failsToAnswer }) },
  play: click("Join Contoso", "You didn’t join Contoso.")
}

export const InvitationForSomeoneElse: Story = { parameters: { url: "/organizations/new?invitation=fabrikam" } }

export const InvitationExpired: Story = { parameters: { url: "/organizations/new?invitation=old" } }

export const JoiningNotAvailable: Story = {
  parameters: withSource({ loadNewOrganizationOptions: async () => notImplemented("joiningOrganizations") })
}
