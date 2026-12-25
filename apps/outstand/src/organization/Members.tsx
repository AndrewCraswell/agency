import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { toast } from "@buildkitgg/shadcn/toast"
import { UserPlus, Copy, ChevronRight } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { workspaceRole, type Assignment, type Directory } from "../domain/identity"
import { searchMatch } from "../shell/searchMatch"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { useDirectory } from "./useDirectory"

type Member = Directory["members"][number]

function AccessForm({
  person,
  save,
  busy,
  cancel
}: {
  person?: Member
  save: (value: Assignment, email: string) => void
  busy: boolean
  cancel: () => void
}) {
  const { account, data } = useOrganization()
  const [email, setEmail] = useState(person?.email ?? "")
  const [all, setAll] = useState(person?.role === "Admin")
  const [grants, setGrants] = useState<Assignment["grants"]>(person?.grants ?? {})

  return (
    <form
      className="grid gap-5 py-4"
      onSubmit={(e) => {
        e.preventDefault()
        save({ role: all ? "Admin" : "Member", grants: all ? {} : grants }, email.trim())
      }}
    >
      {person ? (
        <h3>{person.name}</h3>
      ) : (
        <Label className="grid gap-2">
          Email address
          <Input type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Label>
      )}
      {account.session?.role !== "Member" && (
        <Label>
          Organization access
          <Choice
            label="Organization access"
            value={all ? "Organization admin" : "Selected workspaces"}
            options={["Selected workspaces", "Organization admin"]}
            onChange={(v) => setAll(v === "Organization admin")}
          />
        </Label>
      )}
      {all ? (
        <p>Organization admins can manage all workspaces, accounts and members.</p>
      ) : (
        <>
          <div className="divide-y">
            {data.workspaces.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 py-3">
                <span>{c.name}</span>
                <Choice
                  label={"Access to " + c.name}
                  options={["No access", ...workspaceRole.options]}
                  value={grants[c.id] ?? "No access"}
                  onChange={(v) => {
                    const next = { ...grants }

                    if (v === "No access") {
                      delete next[c.id]
                    } else {
                      next[c.id] = workspaceRole.parse(v)
                    }

                    setGrants(next)
                  }}
                />
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Admins manage workspace settings and accounts. Editors can schedule posts and manage conversations.
            Contributors draft posts. Reviewers see only posts shared for approval.
          </p>
        </>
      )}
      <div className="flex gap-2 justify-end">
        <Button type="button" variant="outline" onClick={cancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || (!all && !Object.keys(grants).length)}>
          {person ? "Save access" : "Create invitation link"}
        </Button>
      </div>
    </form>
  )
}

export function CopyLink({ link }: { link: string }) {
  return (
    <div className="grid gap-2">
      <Label>
        Invitation link
        <Input readOnly onFocus={(e) => e.target.select()} value={link} />
      </Label>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            toast.add({ title: "Link copied" })
          } catch {
            toast.add({ title: "Select and copy the link above." })
          }
        }}
      >
        <Copy />
        Copy link
      </Button>
    </div>
  )
}

export function InviteMember() {
  const { go } = useOrganization()
  const { busy, error, link, run } = useDirectory()

  return (
    <div className="grid gap-4">
      <p>Share a link with one person. They must sign in with the invited email within seven days.</p>
      {link ? (
        <>
          <CopyLink link={link} />
          <Button onClick={() => go("13.08")}>
            View invitations
            <ChevronRight />
          </Button>
        </>
      ) : (
        <AccessForm
          busy={busy}
          cancel={() => go("13.07")}
          save={(grant, email) => run({ action: "invite", email, ...grant })}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Members() {
  const { highlighted } = useOrganization()

  return <DirectoryPanel key={highlighted} query={highlighted} />
}

type DirectoryPanelProps = { query: string }

function DirectoryPanel({ query }: DirectoryPanelProps) {
  const {
    id,
    go,
    modals,
    account: { session },
    data: organization
  } = useOrganization()

  const { busy, error, link, run, data } = useDirectory(true)
  const [edit, setEdit] = useState<Member>()
  const members = id === "13.07"
  const [search, find] = useState(members ? query : "")
  const [role, filter] = useState("All roles")
  const [workspaceName, select] = useState("All workspaces")

  const visible = data?.members.filter((person) => {
    const match = (person.name + " " + person.email).toLowerCase().includes(search.trim().toLowerCase())
    const grant = organization.workspaces.find((c) => c.name === workspaceName)

    if (grant && person.role === "Member" && !person.grants[grant.id]) {
      return false
    }

    if (role === "All roles" || person.role === role) {
      return match
    }

    return match && (grant ? person.grants[grant.id] === role : Object.values(person.grants).some((v) => v === role))
  })

  if (!session) {
    return null
  }

  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between">
        <Tabs
          value={id}
          onValueChange={(v) => {
            setEdit(undefined)
            go(v)
          }}
        >
          <TabsList>
            <TabsTrigger value="13.07">Members</TabsTrigger>
            <TabsTrigger value="13.08">Invitations</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button onClick={() => go("13.09")}>
          <UserPlus />
          Invite people
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {link && <CopyLink link={link} />}
      {!data && !error && <output>Loading members…</output>}
      {members && (
        <div className="flex gap-2 items-center">
          <Input
            type="search"
            aria-label="Search members"
            placeholder="Search members"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <Choice
            label="Filter by role"
            options={["All roles", "Owner", "Member", ...workspaceRole.options]}
            value={role}
            onChange={filter}
          />
          {organization.workspaces.length > 1 && (
            <Choice
              label="Filter by workspace"
              options={["All workspaces", ...organization.workspaces.map((c) => c.name)]}
              value={workspaceName}
              onChange={select}
            />
          )}
        </div>
      )}
      {members && visible?.length === 0 && <p>No members match these filters.</p>}
      {members &&
        visible?.map((person) => {
          const canEdit =
            person.id !== session.user && person.role !== "Owner" && (session.role !== "Member" || person.manageable)

          return (
            <div
              key={person.id}
              {...searchMatch(!!query && query === search && person.email === query)}
              className="border-b pb-4 data-[state=selected]:bg-muted"
            >
              <div className="flex gap-3 items-center">
                <Face name={person.name} />
                <div className="flex-1">
                  <strong>{person.name}</strong>
                  <p className="text-sm text-muted-foreground">{person.email}</p>
                  {person.active && <small>Last active {new Date(person.active).toLocaleDateString()}</small>}
                </div>
                <Badge variant="secondary">{person.role}</Badge>
                {canEdit && (
                  <>
                    <Button disabled={busy} variant="outline" size="sm" onClick={() => setEdit(person)}>
                      Edit access
                    </Button>
                    {session.role === "Owner" && person.role === "Admin" && (
                      <Button
                        disabled={busy}
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (
                            await modals.confirm({
                              title: "Transfer ownership to " + person.name + "?",
                              body: "They will control billing and ownership. You’ll become an organization admin."
                            })
                          ) {
                            await run({ action: "transfer", id: person.id })
                          }
                        }}
                      >
                        Transfer ownership
                      </Button>
                    )}
                    <Button
                      disabled={busy}
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (
                          await modals.confirm({
                            title: "Remove " + person.name + "?",
                            body:
                              session.role === "Member"
                                ? "They’ll lose access to this workspace."
                                : "They’ll lose access to this organization and its workspaces."
                          })
                        ) {
                          await run({ action: "remove", id: person.id })
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </>
                )}
              </div>
              {Object.entries(person.grants).map(([key, role]) => (
                <p className="pl-11 text-sm text-muted-foreground" key={key}>
                  {organization.workspaces.find((c) => c.id === key)?.name} / {role}
                </p>
              ))}
              {edit?.id === person.id && (
                <AccessForm
                  busy={busy}
                  person={person}
                  cancel={() => setEdit(undefined)}
                  save={async (value) => {
                    if (await run({ action: "update", id: person.id, ...value })) {
                      setEdit(undefined)
                    }
                  }}
                />
              )}
            </div>
          )
        })}
      {!members && data?.invitations.length === 0 && <p>No invitations yet.</p>}
      {!members &&
        data?.invitations.map((invite) => (
          <div
            key={invite.id}
            {...searchMatch(invite.id === query)}
            className="flex items-center gap-3 border-b py-3 data-[state=selected]:bg-muted"
          >
            <div className="flex-1">
              <strong>{invite.email}</strong>
              <p className="text-sm text-muted-foreground">
                {invite.role} / {new Date(invite.expires).toLocaleDateString()}
              </p>
            </div>
            <Badge variant="outline">{invite.status}</Badge>
            {["Pending", "Expired"].includes(invite.status) && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run({ action: "renew", id: invite.id })}
                >
                  Replace link
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => run({ action: "revoke", id: invite.id })}
                >
                  Revoke
                </Button>
              </>
            )}
          </div>
        ))}
    </section>
  )
}
