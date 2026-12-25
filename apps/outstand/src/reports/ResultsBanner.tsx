import { Button } from "@buildkitgg/shadcn/button"
import { FileText } from "lucide-react"
import type { ReactNode } from "react"

type ResultsBannerProps = {
  label: string
  headline: string
  insight: string
  action?: { label: string; onClick: () => void; expanded?: boolean }
  children?: ReactNode
}

export function ResultsBanner({ label, headline, insight, action, children }: ResultsBannerProps) {
  return (
    <div className="bg-secondary rounded-xl pt-3 pb-9 px-[22px] space-y-2">
      <div className="flex items-center justify-between gap-4 min-h-[100px]">
        <div>
          <small className="uppercase font-bold tracking-wider text-[11px] text-primary">{label}</small>
          <h2 className="my-2.5 text-[19px] font-bold tracking-tight">{headline}</h2>
          <p className="text-muted-foreground">{insight}</p>
        </div>
        {action && (
          <Button
            className="min-w-[232px] mt-6 text-[13px] font-semibold relative"
            aria-expanded={action.expanded}
            onClick={action.onClick}
          >
            <FileText className="absolute left-3" />
            {action.label}
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}
