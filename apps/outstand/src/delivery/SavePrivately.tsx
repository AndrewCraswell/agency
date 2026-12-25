import { Button } from "@buildkitgg/shadcn/button"
import { ChannelMark } from "../compose/ChannelMark"
import { Preview } from "../compose/Preview"
import { useOrganization } from "../context"
import { Face } from "../ui/Face"

export function SavePrivately({ parent }: { parent: string }) {
  const { account, save, draft: p, go, nameOf } = useOrganization()

  if (account.session?.access === "Contributor") {
    return null
  }

  return (
    <>
      <div className="flex items-center gap-3 mt-6 pr-10 mb-3">
        <Face name={nameOf(p.workspaceId)} large />
        <h2 className="grow text-[15px]">{nameOf(p.workspaceId)}</h2>
        {p.channels.map((c) => (
          <ChannelMark key={c} channel={c} />
        ))}
      </div>
      <Preview post={p} layout="client" />
      <p className="text-muted-foreground mt-1">
        Live delivery is off. Save this as a private draft to continue editing.
      </p>
      <div className="flex justify-end gap-3 mt-auto pt-5 border-t [&>button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button className="w-40" onClick={() => save({ ...p, status: "Draft" })}>
          Save draft
        </Button>
      </div>
    </>
  )
}
