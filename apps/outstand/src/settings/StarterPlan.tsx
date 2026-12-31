import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { dollars, monthlyPrice } from "./billingPreview"
import { useBillingPreview } from "./useBillingPreview"

export function StarterPlan() {
  const { account, workspace, data, go } = useOrganization()
  const { saving, error, sample, update } = useBillingPreview()
  const [keep, set] = useState(workspace.id)
  const selected = data.workspaces.find((c) => c.id === keep)
  const options = data.accounts.filter((a) => a.workspaceId === selected?.id && a.state !== "Pending")
  const [accounts, retain] = useState<string[]>(() => (account.demo ? options.slice(0, 3).map((a) => a.id) : []))
  const affected = data.workspaces.length - 1

  return (
    <>
      <h2 className="mt-4">{dollars(monthlyPrice.Starter)} a month</h2>
      <div className="mt-7 grid gap-2 [&>div]:w-full [&_select]:w-full [&_select]:h-10">
        <h3 className="text-[13px]">Workspace to keep</h3>
        <NativeSelect
          aria-label="Workspace to keep"
          value={keep}
          onChange={(event) => {
            set(event.target.value)
            retain([])
          }}
        >
          {data.workspaces.map((client) => (
            <NativeSelectOption key={client.id} value={client.id}>
              {client.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <fieldset className="mt-[46px]">
        <legend className="mb-8 text-[11px] text-muted-foreground font-semibold uppercase tracking-widest">
          Keep up to 3 accounts
        </legend>
        <div className="grid gap-[35px] max-h-[min(35svh,246px)] overflow-y-auto px-1 -mx-1 py-1 -my-1">
          {options.map((a) => (
            <Label key={a.id} className="gap-4 font-normal">
              <Checkbox
                checked={accounts.includes(a.id)}
                disabled={accounts.length >= 3 && !accounts.includes(a.id)}
                onCheckedChange={(v) => retain(v ? [...accounts, a.id] : accounts.filter((k) => k !== a.id))}
              />
              <ChannelMark channel={a.platform} decorative />
              {a.platform}
              {options.some((other) => other.id !== a.id && other.platform === a.platform) && " / " + a.name}
            </Label>
          ))}
          {!options.length && <p>No accounts for this workspace.</p>}
        </div>
      </fieldset>
      <p className="mt-[66px] rounded-xl min-h-[130px] bg-amber-50 dark:bg-muted text-amber-900 dark:text-amber-200 border p-4 text-[15px]">
        {affected > 0 && (
          <>
            {affected} other {affected === 1 ? "workspace" : "workspaces"} would be affected.{" "}
          </>
        )}
        This preview keeps your workspaces and connected accounts intact.
      </p>
      <footer className="mt-auto flex flex-wrap gap-3 justify-end pt-6 border-t [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go("14.01")}>
          Cancel
        </Button>
        {sample && selected && (
          <Button
            className="w-[160px]"
            disabled={saving}
            onClick={() =>
              void update({ change: { action: "starter", workspace: selected.id, accounts } }, "Starter preview saved")
            }
          >
            {saving ? "Saving…" : "Switch to Starter"}
          </Button>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </footer>
    </>
  )
}
