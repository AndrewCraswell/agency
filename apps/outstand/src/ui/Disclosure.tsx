import { Collapsible, CollapsibleContent } from "@buildkitgg/shadcn/collapsible"
import type { ReactNode } from "react"

// The existing toggle can live in a separate toolbar. Exclude the contents
// from keyboard navigation as soon as the closing animation starts.
export function Disclosure({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <Collapsible open={open} className="contents">
      <CollapsibleContent inert={!open} className="min-w-0 overflow-clip [overflow-clip-margin:5px]">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
