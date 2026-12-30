import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Button } from "@buildkitgg/shadcn/button"
import { Eye, Info } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { DestinationList } from "./DestinationList"
import { ConnectionPanel } from "./ManagedAccounts"
import { sampleProgress } from "./request"
import { RequestProgress } from "./RequestProgress"

type AccountStepProps = { page: string }

export function AccountStep() {
  const { account, workspace, id: page } = useOrganization()

  return account.demo ? <SampleAccountStep page={page} /> : <ConnectionPanel key={workspace.id + page} />
}

function SampleAccountStep({ page }: AccountStepProps) {
  const { go, data, workspace } = useOrganization()
  const { rows, name, recipient } = sampleProgress(data, workspace.id)

  if (page === "11.06") {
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

  return <SampleLocations key={workspace.id} />
}

function SampleLocations() {
  const { workspace, data, go, settings } = useOrganization()
  const key = "sampleLocations-" + workspace.id

  const options = (workspace.savedLocations ?? []).map(({ name, value }) => ({
    id: name + " / " + value,
    name,
    detail: value
  }))

  const saved = data.preferences[key]?.split("\n")
  const [ids, choose] = useState(() => options.filter((o) => saved?.includes(o.id)).map((o) => o.id))

  if (!options.length) {
    return (
      <>
        <p>Save locations for {workspace.name} in the brand kit to preview them here.</p>
        <Button onClick={() => go("10.03")}>Open brand kit</Button>
      </>
    )
  }

  return (
    <>
      <p className="text-muted-foreground">
        {workspace.name} has {options.length === 1 ? "one saved location" : options.length + " saved locations"}. Each
        location counts as a separate account.
      </p>
      <DestinationList options={options} ids={ids} choose={choose} locations />
      <Alert className="bg-muted border-none">
        <Info />
        <AlertDescription className="text-inherit">
          This sample saves your selection without connecting any accounts.
        </AlertDescription>
      </Alert>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => go("11.01")}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            settings(key, ids.join("\n"))
            go("11.01")
          }}
        >
          {ids.length ? "Save " + ids.length + (ids.length === 1 ? " location" : " locations") : "Save selection"}
        </Button>
      </div>
    </>
  )
}
