import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Switch } from "@buildkitgg/shadcn/switch"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { createAuthClient } from "better-auth/react"
import { CircleCheck, Plus, Info, Lock, Mail, Globe } from "lucide-react"
import { useState } from "react"
import { z } from "zod"
import { saveSettings } from "../application/preferences"
import { useOrganization } from "../context"
import { approvalLabels, reviewers } from "../domain/approval"
import { newStep, readSteps, stepsError } from "../domain/approvalSteps"
import { channels, sites } from "../domain/model"
import { canOpen } from "../organization/access"
import { Members } from "../organization/Members"
import { AccountMenu } from "../shell/AccountMenu"
import { Choice } from "../ui/Choice"
import { Face, ProfileAvatar } from "../ui/Face"
import { Field } from "../ui/Field"
import { ReviewStep } from "./ReviewStep"
import { SamplePhoto } from "./SamplePhoto"
import { Subscription } from "./Subscription"
import { zones } from "./timeZones"
import { useSettingsSave } from "./useSettingsSave"
import { WorkspaceSettings } from "./WorkspaceSettings"
import { WritingSettings } from "./WritingSettings"

export function SettingsView() {
  const { id, data, workspace, account, change, go } = useOrganization()
  const { saving, error, submit } = useSettingsSave()
  const [name, set] = useState(data.displayName)
  const [editingApprovers, setEditingApprovers] = useState(false)
  const [company, rename] = useState(workspace.name)
  const [url, setSite] = useState(workspace.site)
  const [changes, setPrefs] = useState<Record<string, string>>({})
  const prefs = { ...data.preferences, ...changes }
  const billing = id.startsWith("14.")

  const groups = [
    {
      heading: "Your account",
      links: [
        ["13.01", "Profile"],
        ["13.02", "Notifications"]
      ]
    },
    {
      heading: workspace.name,
      links: [
        ["13.04", "General"],
        ["13.05", "Approvals"],
        ["13.10", "Integrations"],
        ["13.06", "AI writing"]
      ]
    },
    {
      heading: data.name,
      links: [
        ["13.07", "Members"],
        ["14.01", "Plan and billing"],
        ["13.12", "Audit log"]
      ]
    }
  ]

  const active = billing ? "14.01" : id
  const selected = active === "13.08" ? "13.07" : active
  const title = groups.flatMap((g) => g.links).find(([key]) => key === selected)?.[1]
  const memberPage = !account.demo && selected === "13.07"
  const editing = ["13.01", "13.02", "13.04", "13.05", "13.06"].includes(id)

  function update(key: string, v: string) {
    if (key === workflow && v === "One step" && prefs[scopeKey] === "No channels") {
      setPrefs({ ...changes, [key]: v, [scopeKey]: "All channels" })

      return
    }

    setPrefs({ ...changes, [key]: v })
  }

  async function write() {
    if (id === "13.01" && !account.demo && name.trim() !== data.displayName) {
      const result = await createAuthClient().updateUser({ name: name.trim() })

      if (result.error) {
        throw new Error("Name update failed")
      }
    }

    change(
      (w) =>
        saveSettings(w, id === "13.05" && !ordered ? { ...changes, [config]: "" } : changes, {
          name: id === "13.01" ? name : undefined,
          workspace: id === "13.04" ? { id: workspace.id, company, url } : undefined,
          workflow: id === "13.05" ? workflow : undefined
        }),
      "Updated " + title
    )
  }

  function validationError() {
    if (id === "13.01" && (!name.trim() || name.trim().length > 250)) {
      return "Enter a display name of up to 250 characters."
    }

    if (id === "13.04" && (!company.trim() || company.trim().length > 150)) {
      return "Enter a client name of up to 150 characters."
    }

    if (id === "13.04" && url.trim().length > 250) {
      return "Use a website address of up to 250 characters."
    }

    return ""
  }

  const formError = validationError()

  function select(label: string, options: string[], key = workspace.id + label) {
    return (
      <Label key={key} className="grid gap-3">
        {label}
        <Choice label={label} value={prefs[key] || options[0]} options={options} onChange={(v) => update(key, v)} />
      </Label>
    )
  }

  function segment(label: string, options: string[], preset = options[0]) {
    const key = workspace.id + label

    return (
      <Tabs value={prefs[key] || preset} onValueChange={(v) => update(key, v)}>
        <TabsList aria-label={label} className="w-full xl:w-1/2">
          {options.map((option) => (
            <TabsTrigger value={option} key={option}>
              {option}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    )
  }

  function check(label: string) {
    const key = workspace.id + label

    return (
      <Label>
        <Checkbox
          checked={(prefs[key] ?? (label === "Require approval for boosts" ? "yes" : "no")) === "yes"}
          onCheckedChange={(value) => update(key, value ? "yes" : "no")}
        />
        {label}
      </Label>
    )
  }

  const reminderOptions = ["24 hours", "48 hours", "Never"]
  const editorReminder = prefs[workspace.id + "Internal reminder"] || reminderOptions[0]
  const workflow = workspace.id + "Approval workflow"
  const ordered = (prefs[workflow] ?? "In order") === "In order"
  const config = workspace.id + "approvalSteps"
  const configured = readSteps(prefs[config])
  const steps = configured.length ? configured : [newStep(1)]
  const scopeKey = workspace.id + "Applies to"
  const internalOnly = ordered && prefs[scopeKey] === "No channels"
  const approvers = reviewers({ ...data, preferences: prefs }, workspace.id)
  const required = prefs[workspace.id + "Who must approve?"] === "Everyone listed"

  const invalidApprovers =
    approvers.length > 100 || approvers.some((email) => !z.email().max(254).safeParse(email).success)

  const listError = invalidApprovers ? "Enter up to 100 valid email addresses separated by commas." : ""

  const selectionError =
    required && !approvers.length ? "List the email addresses of the reviewers who must approve." : ""

  const approvalError =
    id === "13.05" && prefs[workflow] !== "Off"
      ? (ordered && stepsError(prefs[config])) || (!internalOnly && (listError || selectionError))
      : ""

  const labels = prefs[workspace.id + "approvalLabels"] ?? ""
  const labelSelection = approvalLabels(labels)

  const invalidLabels =
    id === "13.05" &&
    prefs[workflow] !== "Off" &&
    prefs[workspace.id + "Applies to"] === "Selected labels" &&
    (!labelSelection.size || labelSelection.size > 40 || [...labelSelection].some((label) => label.length > 150))

  const requirements = approvers.length
    ? new Intl.ListFormat("en").format(approvers) + " (all required)"
    : "List the reviewers below"

  const approvalScope =
    prefs[workspace.id + "Who must approve?"] === "Two reviewers"
      ? "Two different reviewers must approve each version."
      : "Any reviewer can approve each version."

  const directReview =
    prefs[workflow] === "Off"
      ? "New posts can skip approval. Reviews in progress keep their current steps."
      : "Send selected versions straight to your client. An editor reviews posts without a client step."

  function toggle(label: string) {
    const key = workspace.id + label

    return (
      <Label key={label} className="flex justify-between gap-3">
        {label}
        <Switch
          disabled={saving}
          checked={prefs[key] === "yes"}
          onCheckedChange={(on) => update(key, on ? "yes" : "no")}
        />
      </Label>
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[10rem_minmax(0,1fr)] xl:grid-cols-[13.625rem_minmax(0,1fr)] gap-2 lg:gap-6 xl:gap-[41px] pr-1">
      <div className="lg:hidden [&_[data-slot=native-select-wrapper]]:w-full">
        <NativeSelect
          disabled={saving}
          aria-label="Settings section"
          value={selected}
          onChange={(event) => go(event.target.value)}
        >
          {groups.map(({ heading, links }) => (
            <optgroup key={links[0]?.[0]} label={heading}>
              {links
                .filter(([key]) => canOpen(key, account.session))
                .map(([key, label]) => (
                  <NativeSelectOption key={key} value={key}>
                    {label}
                  </NativeSelectOption>
                ))}
            </optgroup>
          ))}
        </NativeSelect>
      </div>
      <nav aria-label="Settings" className="hidden lg:block border-r -ml-[18px] pr-[18px] space-y-[42px] pt-[30px]">
        {groups.map(({ heading, links }) => (
          <section key={links[0]?.[0]} className="grid gap-[5px]">
            <small className="px-3 mb-[11px] text-[11px] leading-4 uppercase font-semibold tracking-wider truncate">
              {heading}
            </small>
            {links
              .filter(([key]) => canOpen(key, account.session))
              .map(([key, label]) => (
                <Button
                  key={key}
                  className="justify-start h-10 px-[14px]"
                  disabled={saving}
                  aria-current={key === selected ? "page" : undefined}
                  variant={selected === key ? "secondary" : "ghost"}
                  onClick={() => go(key)}
                >
                  {label}
                </Button>
              ))}
          </section>
        ))}
      </nav>
      <section
        aria-busy={saving}
        className="min-w-0 space-y-8 pb-10 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10"
      >
        {id !== "13.12" && (
          <header className="flex flex-wrap gap-2 justify-between items-center pt-6 pb-[30px] border-b">
            <h1>{title}</h1>
            {editing && (
              <Button
                className="w-[157px]"
                onClick={() => void submit(write, "Changes saved")}
                disabled={saving || !!approvalError || invalidLabels || !!formError}
              >
                {saving ? "Saving…" : "Save changes"}
              </Button>
            )}
          </header>
        )}
        {(formError || error) && (
          <p className="text-destructive text-sm" role="alert">
            {formError || error}
          </p>
        )}
        {id === "13.01" && (
          <>
            <div className="flex items-center gap-7 pt-6 pb-8">
              <span className="[&_[data-slot=avatar]]:size-[76px] [&_[data-slot=avatar-fallback]]:font-medium [&_[data-slot=avatar-fallback]]:text-primary [&_[data-slot=avatar-fallback]]:bg-secondary">
                <ProfileAvatar name={name} photo={prefs.sampleProfilePhoto} />
              </span>
              {account.demo ? (
                <SamplePhoto selected={prefs.sampleProfilePhoto} choose={(id) => update("sampleProfilePhoto", id)} />
              ) : (
                <b className="wrap-anywhere">{name}</b>
              )}
            </div>
            <div className="grid gap-9 max-w-[680px] [&_label]:text-[13px] [&_input]:font-normal [&_input]:h-10 [&_select]:font-normal">
              <Field label="Display name" value={name} onChange={set} />
              <Label className="grid gap-2">
                Email
                <div className="relative">
                  <Input
                    className="pr-10"
                    value={account.email || (account.demo && prefs.sampleProfileEmail) || "Local sample organization"}
                    readOnly
                  />
                  <Mail size={16} className="absolute top-3 right-3 text-muted-foreground" />
                </div>
              </Label>
              {account.session?.role !== "Member" && select("Time zone", zones, "profileZone")}
              <small>
                {account.session?.role === "Member"
                  ? "Set the client’s scheduling time zone in General."
                  : "Digest previews use this time zone. Set the client’s scheduling time zone in General."}
              </small>
            </div>
            <div className="pt-11 border-t flex flex-wrap items-center gap-3">
              <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
                <Lock size={16} />
              </span>
              <div className="grow">
                <h3>Sign-in methods</h3>
                <small>Manage your account and appearance.</small>
              </div>
              <AccountMenu
                trigger={
                  <Button variant="outline" className="w-48 shadow-none text-[13px]">
                    Manage sign-in
                  </Button>
                }
              />
            </div>
          </>
        )}
        {id === "13.04" && (
          <>
            <div className="flex flex-wrap items-center gap-8 pt-2 pb-3">
              <span className="[&>span]:size-[58px] [&>span]:rounded-2xl [&_svg]:size-8">
                <Face name={workspace.name} large />
              </span>
              {canOpen("10.01", account.session) && (
                <Button variant="outline" className="w-[166px] shadow-none text-[13px]" onClick={() => go("10.01")}>
                  Change logo
                </Button>
              )}
            </div>
            <div className="grid sm:grid-cols-[0.88fr_1fr] gap-x-5 gap-y-9 [&_label]:text-[13px] [&_input]:h-10 [&_input]:font-normal [&_select]:font-normal">
              <Field label="Client name" value={company} onChange={rename} />
              <div className="relative">
                <Field label="Website" value={url} onChange={setSite} />
                <Globe size={16} className="absolute bottom-3 right-3 text-muted-foreground pointer-events-none" />
              </div>
              {select("Scheduling time zone", zones)}
              {select("Week starts on", ["Monday", "Sunday", "Saturday"])}
            </div>
            <div className="pt-8 pb-9 space-y-1">
              {toggle("Show results to reviewers")}
              <small>Save whether reviewers should see a summary of results.</small>
            </div>
            <div className="max-w-[404px] pb-7 [&_label]:text-[13px] [&_select]:font-normal">
              {select("Review links expire after", ["14 days", "7 days", "30 days"])}
            </div>
            <small>Guest links expire automatically. You can revoke them sooner in Shared links.</small>
          </>
        )}
        {id === "13.05" && (
          <>
            {segment("Approval workflow", ["Off", "One step", "In order"], "In order")}
            <p className="text-muted-foreground text-sm -mt-2 mb-[35px]">
              {ordered
                ? "An editor checks every version. Only the channels you select need client approval."
                : directReview}
            </p>
            {prefs[workflow] !== "Off" && (
              <>
                <div className="grid gap-[11px] mr-2 mb-12">
                  {ordered &&
                    steps.map((step, i) => (
                      <ReviewStep
                        key={i}
                        step={step}
                        accounts={data.accounts.filter((a) => a.workspaceId === workspace.id)}
                        index={i}
                        delay={editorReminder}
                        demo={account.demo}
                        onChange={(s) => update(config, JSON.stringify(steps.map((item, j) => (i === j ? s : item))))}
                        remove={() => {
                          if (steps.length === 1) {
                            setPrefs({ ...changes, [workflow]: "One step", [config]: "" })
                          } else {
                            update(config, JSON.stringify(steps.filter((_, j) => i !== j)))
                          }
                        }}
                      >
                        {i === 0 && select("Internal reminder", reminderOptions)}
                      </ReviewStep>
                    ))}
                  {internalOnly ? (
                    <Button variant="outline" onClick={() => update(scopeKey, "All channels")}>
                      Add client sign-off
                    </Button>
                  ) : (
                    <div className="rounded-xl border px-5 pt-5 pb-[17px] grid gap-7 min-w-0 wrap-anywhere">
                      <div className="flex items-center gap-3">
                        <span className="p-[11px] bg-secondary text-primary rounded-lg">
                          <CircleCheck size={16} />
                        </span>
                        <div>
                          <span className="font-semibold">{ordered ? steps.length + 1 : "1"}　Client sign-off</span>
                          <br />
                          <small>{required ? requirements : approvalScope}</small>
                        </div>
                      </div>
                      <div className="grid md:grid-cols-2 xl:grid-cols-[1.07fr_1fr_1fr] gap-[18px] mt-[12px] pr-2 [&_label]:text-[13px] [&_select]:font-normal [&_select]:shadow-none">
                        {select("Who must approve?", ["Any reviewer", "Two reviewers", "Everyone listed"])}
                        {select("Applies to", [
                          "All channels",
                          "Instagram and Facebook",
                          "Selected accounts",
                          "Selected labels",
                          ...channels,
                          ...sites
                        ])}
                        {select("Remind after", reminderOptions)}
                      </div>
                      {prefs[workspace.id + "Applies to"] === "Selected labels" && (
                        <div className="grid gap-2">
                          <Label htmlFor="approval-labels">Labels that need client approval</Label>
                          <Input
                            id="approval-labels"
                            aria-describedby="approval-labels-help"
                            aria-invalid={invalidLabels}
                            placeholder="Product launch, Events"
                            value={labels}
                            onChange={(event) => update(workspace.id + "approvalLabels", event.target.value)}
                          />
                          <small id="approval-labels-help">
                            Separate labels with commas. A match sends every channel on the post for client approval.
                          </small>
                          {invalidLabels && (
                            <small role="alert" className="text-destructive">
                              Enter 1 to 40 labels, each up to 150 characters.
                            </small>
                          )}
                        </div>
                      )}
                      {prefs[workspace.id + "Applies to"] === "Selected accounts" && (
                        <fieldset className="grid gap-2">
                          <legend className="text-sm font-medium">Accounts that need client approval</legend>
                          <small>
                            Until you select an account, all posts need review. Accounts on the same channel share a
                            decision.
                          </small>
                          {data.accounts
                            .filter((item) => item.workspaceId === workspace.id)
                            .map((item) => {
                              const key = workspace.id + "approvalAccount-" + item.id

                              return (
                                <Label key={item.id}>
                                  <Switch
                                    checked={prefs[key] === "yes"}
                                    onCheckedChange={(checked) => update(key, checked ? "yes" : "no")}
                                  />
                                  {item.name} ({item.platform})
                                </Label>
                              )
                            })}
                        </fieldset>
                      )}
                      <div className="flex max-sm:flex-col justify-between gap-3 pr-4">
                        <details
                          className="grow"
                          open={editingApprovers || !!approvalError}
                          onToggle={(event) => setEditingApprovers(event.currentTarget.open)}
                        >
                          <summary className="text-primary cursor-pointer list-none font-medium">
                            Edit approvers
                          </summary>
                          <Input
                            className="mt-3"
                            aria-label="Approver email addresses"
                            aria-describedby="approvers-help"
                            aria-invalid={!!approvalError}
                            type="email"
                            multiple
                            placeholder="alex@example.com, sam@example.com"
                            value={prefs[workspace.id + "approvers"] || ""}
                            onChange={(e) => update(workspace.id + "approvers", e.target.value)}
                          />
                          <small id="approvers-help" className="block mt-2">
                            Separate addresses with commas. This list applies when everyone listed must approve. Adding
                            someone here doesn’t send an invitation.
                          </small>
                        </details>
                        <Button
                          variant="ghost"
                          className="text-destructive w-48"
                          onClick={() => (ordered ? update(scopeKey, "No channels") : update(workflow, "Off"))}
                        >
                          Remove step
                        </Button>
                      </div>
                    </div>
                  )}
                  {approvalError && (
                    <p role="alert" className="text-destructive">
                      {approvalError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <Button
                      className="w-36 mt-1 shadow-none text-[13px]"
                      variant="outline"
                      disabled={ordered && steps.length >= 6}
                      onClick={() =>
                        ordered
                          ? update(config, JSON.stringify([...steps, newStep(steps.length + 1)]))
                          : update(workflow, "In order")
                      }
                    >
                      <Plus />
                      Add step
                    </Button>
                    {check("Schedule after approval")}
                  </div>
                </div>
                <div className="grid xl:grid-cols-2 gap-9 pr-3 pt-1 [&_label]:text-[13px] [&_select]:font-normal">
                  {select("When someone requests changes", [
                    "Review edited versions again",
                    "Keep previous approvals",
                    "Restart at affected step"
                  ])}
                  <div className="grid gap-3">
                    {check("Require approval for boosts")}
                    {check("Review suggested auto-replies")}
                  </div>
                </div>
              </>
            )}
            <p className="flex gap-2 px-4 py-3 bg-secondary text-secondary-foreground rounded-lg text-[13px] items-center mr-2">
              <Info size={16} />
              {prefs[workspace.id + "When someone requests changes"] === "Restart at affected step"
                ? "Earlier steps stay approved until their content changes. Later steps repeat."
                : "Changes apply to new requests. Reviews in progress keep their current steps."}
            </p>
          </>
        )}
        {id === "13.06" && <WritingSettings>{toggle("Allow writing suggestions")}</WritingSettings>}
        {memberPage && <Members />}
        {billing && <Subscription />}
        {!memberPage && !billing && <WorkspaceSettings prefs={prefs} update={update} />}
      </section>
    </div>
  )
}
