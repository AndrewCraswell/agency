import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { createAuthClient } from "better-auth/react"
import { Building2, Check, ArrowLeft, Plus, ShieldCheck } from "lucide-react"
import { useState, useEffect } from "react"
import { z } from "zod"
import { signOut } from "../auth"
import { useOrganization } from "../context"
import { useDirectory } from "./useDirectory"

function Security() {
  const [message, set] = useState("")
  const [busy, wait] = useState(false)

  async function update(form?: FormData) {
    wait(true)

    try {
      const auth = createAuthClient()

      const result = form
        ? await auth.changePassword({
            currentPassword: z.string().parse(form.get("current")),
            newPassword: z.string().parse(form.get("next")),
            revokeOtherSessions: true
          })
        : await auth.revokeOtherSessions()

      set(
        result.error?.message ??
          (form ? "Password changed. Other sessions have ended." : "Signed out on all other devices.")
      )
    } catch {
      set("Couldn’t update your account. Try again.")
    } finally {
      wait(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        await update(new FormData(form))
        form.reset()
      }}
    >
      <h2 className="flex items-center gap-2">
        <ShieldCheck />
        Account security
      </h2>
      <Label className="grid gap-2">
        Current password
        <Input name="current" required type="password" autoComplete="current-password" />
      </Label>
      <Label className="grid gap-2">
        New password
        <Input name="next" required minLength={10} type="password" autoComplete="new-password" />
      </Label>
      <p className="text-sm text-muted-foreground">
        Use at least 10 characters. Changing your password signs you out on other devices.
      </p>
      <div className="flex gap-2">
        <Button disabled={busy} type="submit">
          Change password
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => update()}>
          Sign out other devices
        </Button>
      </div>
      {message && <output>{message}</output>}
    </form>
  )
}

function Join() {
  const { account } = useOrganization()
  const [token] = useState(() => location.hash.slice(1) || sessionStorage.getItem("invite") || "")
  const { busy, error, run } = useDirectory()
  useEffect(() => {
    const code = location.hash.slice(1)

    if (/^[a-f0-9]{64}$/.test(code)) {
      sessionStorage.setItem("invite", code)
      history.replaceState(null, "", "/join")
    }
  }, [])

  return (
    <div className="grid gap-4">
      <h1>Join an organization</h1>
      {!token && <p>Open the invitation link from your organization to continue.</p>}
      {token && account.demo && (
        <>
          <p>Use the email address your organization invited.</p>
          <a href="/sign-in?join=1">Sign in</a>
          <a href="/register?join=1">Create an account</a>
        </>
      )}
      {token && !account.demo && (
        <>
          <p>Accept the invitation for {account.email} to open the shared organization.</p>
          <Button disabled={busy} onClick={() => run({ action: "accept", token })}>
            Accept invitation
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await createAuthClient().signOut()
              location.assign("/sign-in?join=1")
            }}
          >
            Use a different account
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function OrganizationAccess({ page }: { page: string }) {
  const {
    account: { session, choices, email },
    data,
    go
  } = useOrganization()

  const [name, rename] = useState("")
  const { busy, error, run } = useDirectory()

  return (
    <main className="mx-auto grid w-full max-w-xl gap-5 px-5 py-12">
      <a href="/today" className="flex items-center gap-2 text-sm">
        <ArrowLeft className="size-4" />
        Back to Outstand
      </a>
      <Card>
        <CardContent className="grid gap-5">
          {page === "join" && <Join />}
          {page !== "join" && !session && <a href="/sign-in">Sign in to your account</a>}
          {page !== "join" && page !== "organizations" && session && (
            <>
              <h1>Access restricted</h1>
              <p>Your role doesn’t include this page.</p>
              <a href="/organizations">Switch organization or workspace</a>
            </>
          )}
          {session && page === "organizations" && (
            <>
              <h1>Organizations</h1>
              <p>
                {data.displayName} / {email}
              </p>
              {choices.map((c) => {
                const selected = c.organizationId === session.organizationId && c.workspaceId === session.workspaceId

                return (
                  <Button
                    key={c.organizationId + "/" + c.workspaceId}
                    variant={selected ? "secondary" : "outline"}
                    disabled={busy || selected}
                    className="justify-start"
                    onClick={() =>
                      run({ action: "switch", organizationId: c.organizationId, workspaceId: c.workspaceId })
                    }
                  >
                    <Building2 />
                    {c.label}
                    <Badge variant="outline" className="ml-auto">
                      {c.access}
                    </Badge>
                    {selected && <Check />}
                  </Button>
                )
              })}
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  void run({ action: "create", name })
                }}
              >
                <Label className="grid gap-2">
                  New organization name
                  <Input required maxLength={100} value={name} onChange={(e) => rename(e.target.value)} />
                </Label>
                <Button type="submit" disabled={!name.trim() || busy}>
                  <Plus />
                  Create organization
                </Button>
              </form>
              {error && <p role="alert">{error}</p>}
              {data.workspaces.length > 0 && session.access === "Owner" && (
                <Button variant="outline" onClick={() => go("13.07")}>
                  Manage members
                </Button>
              )}
              <Security />
              <Button variant="outline" onClick={() => signOut()}>
                Sign out
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
