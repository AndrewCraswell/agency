import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { createAuthClient } from "better-auth/react"
import { Asterisk } from "lucide-react"
import { useSyncExternalStore, useState } from "react"
import { z } from "zod"

const credentials = z.object({
  email: z.email(),
  password: z.string().min(1),
  name: z.string().trim().max(120).default("")
})

function skipSubscription() {
  return () => undefined
}

export async function signOut() {
  await createAuthClient().signOut()
  location.assign("/")
}

export function Auth({ register }: { register: boolean }) {
  const [error, setError] = useState("")
  const [pending, setBusy] = useState(false)

  const hydrated = useSyncExternalStore(
    skipSubscription,
    () => true,
    () => false
  )

  const busy = !hydrated || pending
  const submit = register ? "Create account" : "Sign in"

  return (
    <main className="min-h-dvh grid place-items-center bg-muted">
      <Card className="w-full max-w-md">
        <CardContent>
          <form
            method="post"
            className="grid gap-5"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = credentials.safeParse(Object.fromEntries(new FormData(e.currentTarget)))

              if (!form.success || (register && !form.data.name)) {
                setError("Check your details and try again.")

                return
              }

              const { name, email, password } = form.data
              setBusy(true)
              setError("")

              try {
                const authClient = createAuthClient()

                const home = register ? "/setup" : "/today"
                const next = new URLSearchParams(location.search).has("join") ? "/join" : home

                const result = register
                  ? await authClient.signUp.email({ name, email, password, callbackURL: next })
                  : await authClient.signIn.email({ email, password, callbackURL: next })

                if (result.error) {
                  setError(result.error.message || "Check your email and password.")
                } else if (register && !result.data?.token) {
                  setError("Check your email to verify your account before signing in.")
                } else {
                  location.assign(next)
                }
              } catch {
                setError("Unable to sign in. Check your connection and try again.")
              } finally {
                setBusy(false)
              }
            }}
          >
            <div className="flex items-center gap-2 text-xl font-bold text-primary">
              <Asterisk /> outstand
            </div>
            <h1>{register ? "Create your organization account" : "Sign in to Outstand"}</h1>
            {register && (
              <Label className="grid gap-2">
                Name
                <Input name="name" autoComplete="name" required maxLength={120} />
              </Label>
            )}
            <Label className="grid gap-2">
              Email
              <Input type="email" name="email" autoComplete="email" required />
            </Label>
            <Label className="grid gap-2">
              Password
              <Input
                type="password"
                name="password"
                minLength={10}
                autoComplete={register ? "new-password" : "current-password"}
                required
              />
            </Label>
            {register && <small>Use at least 10 characters.</small>}
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>
              {busy ? "Please wait…" : submit}
            </Button>
            <a
              href={
                (register ? "/sign-in" : "/register") +
                (hydrated && new URLSearchParams(location.search).has("join") ? "?join=1" : "")
              }
            >
              {register ? "Sign in instead" : "Create an account"}
            </a>
            {!register && (
              <>
                <a href="/forgot-password">Forgot your password?</a>
                <a href="/verify-email">Resend verification email</a>
              </>
            )}
            {hydrated && ["localhost", "127.0.0.1"].includes(location.hostname) && (
              <a href="/today">Explore the sample organization</a>
            )}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
