import { Button } from "@buildkitgg/shadcn/button"
import { ArrowLeft, ChevronRight } from "lucide-react"
import type { ReactNode } from "react"
import { useOrganization } from "../context"
import { Face } from "../ui/Face"
import { Status } from "../ui/Status"
import { When } from "../ui/When"

type MediaHeaderProps = {
  tools: ReactNode
  children: ReactNode
}

export function MediaHeader({ tools, children }: MediaHeaderProps) {
  const { draft: p, nameOf, edit } = useOrganization()

  return (
    <header className="min-h-[77px] flex flex-wrap py-2 gap-2 lg:gap-4 items-center px-4 lg:px-6 border-b">
      <Button aria-label="Back" variant="outline" size="icon" onClick={() => edit(p)}>
        <ArrowLeft />
      </Button>
      <Face name={nameOf(p.workspaceId)} large />
      <b className="max-w-40 truncate">{nameOf(p.workspaceId)}</b>
      <ChevronRight size={14} className="min-[1281px]:ml-4" />
      <h3 className="truncate min-[1281px]:w-[254px] max-lg:max-w-40">{p.title}</h3>
      <Status post={p} />
      <div className="grow" />
      <small className="max-[1200px]:hidden">Local edits only</small>
      {tools}
      <div className="flex justify-center items-center border h-9 rounded-lg min-[1281px]:w-[214px] max-sm:hidden">
        <When post={p} />
      </div>
      {children}
    </header>
  )
}
