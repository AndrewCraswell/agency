import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { createAuthClient } from "better-auth/react"
import { useState } from "react"
import { z } from "zod"
import { emailAvailable } from "./adapters/identity"

export function Recovery({ page }: { page: string }) {
  const reset = page === "reset-password",
    verify = page === "verify-email"

  const title = reset ? "Set a new password" : "Forgot your password?"
  const label = verify ? "Resend verification email" : "Send reset link"
  const [message, set] = useState("")
  const [busy, wait] = useState(false)

  async function submit(form: FormData) {
    wait(true)

    try {
      const auth = createAuthClient()
      const email = reset ? "" : z.string().parse(form.get("email"))

      if (!reset && !(await emailAvailable())) {
        set("Email delivery isn’t configured for this organization.")

        return
      }

      const requestEmail = () => {
        return verify
          ? auth.sendVerificationEmail({ email, callbackURL: sessionStorage.getItem("invite") ? "/join" : "/today" })
          : auth.requestPasswordReset({ email, redirectTo: "/reset-password" })
      }

      const result = reset
        ? await auth.resetPassword({
            newPassword: z.string().parse(form.get("password")),
            token: new URLSearchParams(location.search).get("token") ?? ""
          })
        : await requestEmail()

      if (result.error) {
        set(
          reset ? "This link is invalid or expired. Request a new one." : "Couldn’t request an email. Try again later."
        )

        return
      }

      set(
        reset
          ? "Your password has changed. Sign in with your new password."
          : "If this email is eligible, a link will arrive shortly."
      )
    } catch {
      set("Check your connection and try again.")
    } finally {
      wait(false)
    }
  }

  return (
    <main className="min-h-dvh grid place-items-center bg-muted">
      <Card className="w-full max-w-md">
        <CardContent>
          <form
            className="grid gap-5"
            method="post"
            onSubmit={(e) => {
              e.preventDefault()
              void submit(new FormData(e.currentTarget))
            }}
          >
            <h1>{verify ? "Verify your email" : title}</h1>
            {reset ? (
              <Label className="grid gap-2">
                New password
                <Input type="password" minLength={10} required autoComplete="new-password" name="password" />
              </Label>
            ) : (
              <Label className="grid gap-2">
                Email
                <Input type="email" required name="email" autoComplete="email" />
              </Label>
            )}
            {message && <output>{message}</output>}
            <Button disabled={busy} type="submit">
              {reset ? "Save password" : label}
            </Button>
            {reset && <a href="/forgot-password">Request a new link</a>}
            <a href="/sign-in">Return to sign in</a>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
