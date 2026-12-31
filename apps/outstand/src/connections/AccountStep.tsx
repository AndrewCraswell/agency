import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Button } from "@buildkitgg/shadcn/button"
import { DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@buildkitgg/shadcn/dialog"
import { Eye, Info } from "lucide-react"
import { useRef, useState } from "react"
import { useOrganization } from "../context"
import { DestinationList } from "./DestinationList"
import { ConnectionPanel } from "./ManagedAccounts"
import { sampleProgress } from "./request"
import { RequestProgress } from "./RequestProgress"

export function AccountStep() {
  const { go, data, workspace, account } = useOrganization()

  if (!account.demo) {
    return <ConnectionPanel key={workspace.id} />
  }

  const { rows, name, recipient } = sampleProgress(data, workspace.id)

  return (
    <>
      <RequestProgress title={"Link preview for " + (name || workspace.name)} recipient={recipient} rows={rows} />
      <p className="rounded-lg p-4 bg-secondary text-secondary-foreground flex items-center gap-3">
        <Info size={16} />
        This is a preview. No invitation was sent.
      </p>
      <Button className="mt-8 relative [&_svg]:absolute [&_svg]:left-3" onClick={() => go("11.10")}>
        <Eye />
        Preview client checklist
      </Button>
      <Button variant="outline" onClick={() => go("11.05")}>
        Review request
      </Button>
    </>
  )
}

export function LocationPanel() {
  const { workspace, data, account, go, settings } = useOrganization()
  const heading = useRef<HTMLHeadingElement>(null)
  const key = "sampleLocations-" + workspace.id

  const options = (workspace.savedLocations ?? []).map(({ name, value }) => ({
    id: name + " / " + value,
    name,
    detail: value
  }))

  const saved = data.preferences[key]?.split("\n")
  const [ids, choose] = useState(() => options.filter((o) => saved?.includes(o.id)).map((o) => o.id))

  const savedCount = options.length === 1 ? "one saved location" : options.length + " saved locations"

  const sample = options.length
    ? workspace.name + " has " + savedCount + ". Each location counts as a separate account."
    : "Save locations for " + workspace.name + " in the brand kit to preview them here."

  const count = ids.length === 1 ? "1 location" : ids.length + " locations"

  function save() {
    settings(key, ids.join("\n"))
    go("11.01")
  }

  return (
    <DialogContent
      initialFocus={heading}
      className="connection-surface max-h-[calc(100svh-2rem)] sm:max-w-[520px] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0"
    >
      <DialogHeader className="px-6 pt-5 pr-12 pb-5 gap-2">
        <DialogTitle className="text-base leading-5 font-semibold outline-none" ref={heading} tabIndex={-1}>
          Choose Google Business locations
        </DialogTitle>
        <DialogDescription className="text-[13px] leading-[19px] wrap-anywhere">
          {account.demo
            ? sample
            : "Select the locations you manage for " + workspace.name + ". Each location counts as a separate account."}
        </DialogDescription>
      </DialogHeader>
      {!account.demo && (
        <div className="grid gap-4 overflow-y-auto px-6 pb-5">
          <ConnectionPanel />
        </div>
      )}
      {account.demo && !!options.length && (
        <div className="grid gap-4 overflow-y-auto px-6 pb-5 [&_li]:min-h-[58px]">
          <DestinationList options={options} ids={ids} choose={choose} locations />
          <Alert className="bg-muted border-none py-4" aria-live="polite">
            <Info />
            <AlertDescription className="text-[13px] leading-[19px]">
              <p>
                <strong className="font-semibold text-foreground">
                  {ids.length ? count + " selected." : "No locations selected."}
                </strong>{" "}
                You can preview these locations without connecting any accounts.
              </p>
            </AlertDescription>
          </Alert>
        </div>
      )}
      {account.demo && (
        <DialogFooter className="px-4 py-3 border-t bg-muted/50 rounded-b-xl">
          <Button size="sm" variant="outline" onClick={() => go("11.01")}>
            Cancel
          </Button>
          {options.length ? (
            <Button size="sm" onClick={save}>
              {ids.length ? "Save " + count : "Save selection"}
            </Button>
          ) : (
            <Button size="sm" onClick={() => go("10.03")}>
              Open brand kit
            </Button>
          )}
        </DialogFooter>
      )}
    </DialogContent>
  )
}
