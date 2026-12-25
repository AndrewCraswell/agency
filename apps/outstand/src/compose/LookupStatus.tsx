import { Button } from "@buildkitgg/shadcn/button"
import { Spinner } from "@buildkitgg/shadcn/spinner"
import { CircleAlert } from "lucide-react"
import type { useComposeLookup } from "./useComposeLookup"

type Props = { result: ReturnType<typeof useComposeLookup>; pending: string }

export function LookupStatus({ result, pending }: Props) {
  if (result.loading) {
    return (
      <output className="flex items-center gap-2 p-3 text-[13px] text-muted-foreground">
        <Spinner aria-hidden="true" className="motion-reduce:animate-none" />
        {pending}
      </output>
    )
  }

  if (!result.issue) {
    return null
  }

  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-[13px]">
      <CircleAlert size={16} className="shrink-0 text-destructive" />
      <span className="grow">{result.issue}</span>
      <Button size="sm" variant="outline" onClick={result.retry}>
        Try again
      </Button>
    </div>
  )
}
