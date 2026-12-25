import { Button } from "@buildkitgg/shadcn/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@buildkitgg/shadcn/input-group"
import { Label } from "@buildkitgg/shadcn/label"
import { Globe, Mail } from "lucide-react"
import { useState } from "react"
import { z } from "zod"
import { addWorkspace } from "../application/workspaces"
import { useOrganization } from "../context"
import { newWorkspace } from "../domain/posts"
import { dollars, monthlyPrice } from "../settings/billingPreview"
import { Choice } from "../ui/Choice"
import { Field } from "../ui/Field"

export function NewWorkspace({ parent }: { parent: string }) {
  const { data, change, go, flush } = useOrganization()
  const [name, rename] = useState("")
  const [site, set] = useState("")
  const [location, setLocation] = useState("")
  const [showLocation, expand] = useState(false)
  const [who, setWho] = useState("Prepare a link for the client")
  const [contact, setContact] = useState("")
  const [saving, setSaving] = useState(false)
  const duplicate = data.workspaces.some((c) => c.name.toLowerCase() === name.trim().toLowerCase())
  const badEmail = !!contact.trim() && !z.email().safeParse(contact.trim()).success

  const invalid =
    name.trim().length > 150 || location.length > 250 || site.length > 250 || badEmail || !name.trim() || duplicate

  async function save() {
    if (invalid || saving) {
      return
    }

    const c = { ...newWorkspace(name.trim()), site: site.trim(), location: location.trim() }
    setSaving(true)

    change((w) => addWorkspace(w, c, contact), "Created " + c.name)

    if (await flush()) {
      const next = who === "I’ll connect them" ? "11.01" : "01.03"
      go(who === "Prepare a link for the client" ? "11.05" : next)

      return
    }

    setSaving(false)
  }

  return (
    <>
      <p className="text-muted-foreground -mt-2">Keep this client’s posts, files and approvals together.</p>
      <section className="grid gap-7 mt-1 [&_label]:text-[13px] [&_label]:font-semibold [&_input]:font-normal [&_[data-slot=input]]:h-10 [&_[data-slot=input]]:shadow-none [&_[data-slot=input-group]]:h-10 [&_[data-slot=input-group]]:shadow-none">
        <div className="grid gap-1">
          <Field label="Client name" value={name} onChange={rename} />
          {duplicate && (
            <small role="alert" className="text-destructive">
              This client already has a workspace.
            </small>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="client-website">Website</Label>
          <InputGroup>
            <InputGroupInput
              id="client-website"
              maxLength={250}
              placeholder="example.com"
              value={site}
              onChange={(e) => set(e.target.value)}
            />
            <InputGroupAddon align="inline-end">
              <Globe />
            </InputGroupAddon>
          </InputGroup>
          {showLocation ? (
            <Field label="Location" value={location} onChange={setLocation} />
          ) : (
            <div className="flex items-center justify-between gap-3">
              <small>You can import the website in Brand kit.</small>
              <Button variant="link" className="px-0 h-5 text-xs" onClick={() => expand(true)}>
                Add location
              </Button>
            </div>
          )}
        </div>
        <div className="grid gap-2 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:w-full [&_select]:h-10 [&_select]:shadow-none">
          <h3 className="text-[13px]">Who will connect the accounts?</h3>
          <Choice
            label="Who will connect the accounts?"
            value={who}
            onChange={setWho}
            options={["I’ll connect them", "Prepare a link for the client", "Decide later"]}
          />
          <InputGroup className="mt-1.5">
            <InputGroupInput
              type="email"
              autoComplete="off"
              aria-label="Client contact email (optional)"
              placeholder="Client email (optional)"
              maxLength={250}
              aria-invalid={badEmail}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
            <InputGroupAddon align="inline-end">
              <Mail />
            </InputGroupAddon>
          </InputGroup>
          {badEmail && (
            <small role="alert" className="text-destructive">
              Enter a valid email or leave this blank.
            </small>
          )}
        </div>
        <small>
          Pro costs {dollars(monthlyPrice.Pro)} per workspace each month. Creating this workspace won’t charge you or
          send an invitation.
        </small>
      </section>
      <footer className="mt-auto border-t pt-[22px] flex justify-end gap-3 [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button className="w-40" disabled={invalid || saving} onClick={save}>
          {saving ? "Creating…" : "Create workspace"}
        </Button>
      </footer>
    </>
  )
}
