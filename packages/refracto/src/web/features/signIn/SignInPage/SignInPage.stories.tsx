import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { SignInPage } from "./SignInPage.tsx"

const meta = {
  title: "Pages/SignIn",
  component: SignInPage,
  parameters: { url: "/sign-in" }
} satisfies Meta<typeof SignInPage>

export default meta

type Story = StoryObj<typeof meta>

export const SignedOut: Story = {}

export const NotAvailableYet: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Sign in with Microsoft" }))
    await screen.findByText("Signing in isn’t available yet")
  }
}
