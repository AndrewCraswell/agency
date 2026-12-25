import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { Mail } from "lucide-react"
import { useState } from "react"
import { z } from "zod"
import { invitationDraft } from "../application/preferences"
import { useOrganization } from "../context"
import { InviteMember } from "../organization/Members"
import { Choice } from "../ui/Choice"
import { Field } from "../ui/Field"

export function Invite() {
  const { account } = useOrganization()

  return account.demo ? <SampleInvite /> : <InviteMember />
}

function SampleInvite() {
  const { workspace, go, change, data } = useOrganization()
  const [email, address] = useState(data.preferences.invite || "")
  const [role, set] = useState(data.preferences.inviteRole || "Member")

  const [choices, pick] = useState<Record<string, string>>(() => {
    if (!data.preferences.invite) {
      return { [workspace.id]: "Reviewer" }
    }

    return Object.fromEntries(
      data.workspaces.map((c) => [c.id, data.preferences["invite-access-" + c.id] || "No access"])
    )
  })

  const access = data.workspaces
    .filter((c) => choices[c.id] && choices[c.id] !== "No access")
    .map((c) => c.name + " (" + choices[c.id] + ")")

  return (
    <>
      <div className="relative pt-6 [&_input]:h-10 [&_input]:pr-9 [&_input]:font-normal">
        <Field label="Invitation email" type="email" value={email} onChange={address} />
        <Mail size={16} className="absolute bottom-3 right-3 text-muted-foreground pointer-events-none" />
      </div>
      <Label className="grid gap-3 pt-3 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10 [&_select]:font-normal">
        Organization role
        <Choice label="Organization role" value={role} options={["Member", "Admin"]} onChange={set} />
      </Label>
      <h3 className="pt-14 pb-2 text-muted-foreground uppercase text-[11px] leading-4 tracking-wider">
        Workspace access
      </h3>
      {data.workspaces.map((c) => (
        <div
          key={c.id}
          className="flex gap-3 justify-between items-center [&_[data-slot=native-select-wrapper]]:w-[173px] [&_select]:h-10 [&_select]:text-[13px]"
        >
          <Label>
            <Checkbox
              checked={!!choices[c.id] && choices[c.id] !== "No access"}
              onCheckedChange={(v) => pick({ ...choices, [c.id]: v ? "Reviewer" : "No access" })}
            />
            {c.name}
          </Label>
          <Choice
            label={c.name + " access"}
            value={choices[c.id] || "No access"}
            options={["No access", "Reviewer", "Editor", "Contributor"]}
            onChange={(v) => pick({ ...choices, [c.id]: v })}
          />
        </div>
      ))}
      <small className="pt-5 pb-3">
        Reviewers can comment and approve posts. Draft invitations stay private and grant no access.
      </small>
      <div className="mt-auto border-t pt-6 flex gap-3 justify-end">
        <Button className="w-[86px]" variant="outline" onClick={() => go("13.07")}>
          Cancel
        </Button>
        <Button
          disabled={!z.email().safeParse(email).success || !access.length}
          onClick={() => {
            change((w) => invitationDraft(w, { email, role, choices, access }))
            go("13.08")
          }}
        >
          Save invitation draft
        </Button>
      </div>
    </>
  )
}
