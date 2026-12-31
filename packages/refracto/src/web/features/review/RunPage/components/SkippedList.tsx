import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, Body1Strong } from "@fluentui/react-components"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { RunOverview } from "../../../../../review/model.ts"
import { useGetSkippedQuery } from "../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { WindowedPages, PagePlaceholder } from "../../../../shared/components/WindowedPages.tsx"

export function SkippedList({ run }: { run: RunOverview }) {
  const [open, setOpen] = useState(false)

  if (!run.notCaptured) {
    return null
  }

  const { componentCount, since } = run.notCaptured

  return (
    <Accordion collapsible onToggle={(_, data) => setOpen(data.openItems.length > 0)}>
      <AccordionItem value="skipped">
        <AccordionHeader>{plural(componentCount, "component")} not captured</AccordionHeader>
        <AccordionPanel>
          <Quiet>The files they load haven’t changed since {since ? `commit ${since}` : "an earlier run"}.</Quiet>
          {open && (
            <WindowedPages
              count={componentCount}
              pageSize={32}
              estimate={(n) => n * 48}
              render={(from, count, height) => <SkippedPage id={run.id} from={from} count={count} height={height} />}
            />
          )}
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  )
}

function SkippedPage({ id, from, count, height }: { id: string; from: number; count: number; height: number }) {
  const { currentData, error, isFetching, refetch } = useGetSkippedQuery({ id, from, count })

  if (error) {
    return <LoadError subject="These components" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  return currentData.map((item) => (
    <div key={item.id}>
      <Body1Strong block>{item.name}</Body1Strong>
      <Quiet>{plural(item.storyCount, "story", "stories")}</Quiet>
    </div>
  ))
}
