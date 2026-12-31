import { Button } from "@fluentui/react-components"
import { useDebouncedValue } from "@mantine/hooks"
import { groupBy } from "es-toolkit"
import type { Verdict } from "../../../../../../review/model.ts"
import { useGetLinesQuery } from "../../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { WindowedPages, PagePlaceholder } from "../../../../../shared/components/WindowedPages.tsx"
import type { Review } from "../../../useReview.ts"
import { DecidedComponent } from "./DecidedComponent.tsx"

type DecidedPagesProps = { id: string; review: Review; verdict: Verdict; text: string; onClear: () => void }

export function DecidedPages(props: DecidedPagesProps) {
  const [text] = useDebouncedValue(props.text, 180)
  const { id, review, verdict } = props

  const { currentData, error, isFetching, refetch } = useGetLinesQuery({
    id,
    search: { ...review.edits, text, group: "done", verdict, from: 0, count: 1 }
  })

  if (error) {
    return <LoadError subject="These stories" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={360} />
  }

  if (!currentData.groups.done) {
    return (
      <div>
        {text ? (
          <>
            Nothing matches <Button onClick={props.onClear}>Clear search</Button>
          </>
        ) : (
          "Nothing here anymore"
        )}
      </div>
    )
  }

  return (
    <WindowedPages
      key={text + verdict}
      count={currentData.groups.done}
      pageSize={24}
      starts={currentData.pages?.done}
      estimate={(n) => n * 58}
      render={(from, count, height) => <DecidedPage {...props} text={text} from={from} count={count} height={height} />}
    />
  )
}

function DecidedPage({
  id,
  review,
  verdict,
  text,
  from,
  count,
  height
}: DecidedPagesProps & { from: number; count: number; height: number }) {
  const { currentData, error, isFetching, refetch } = useGetLinesQuery({
    id,
    search: { ...review.edits, text, group: "done", verdict, from, count }
  })

  if (error) {
    return <LoadError subject="These stories" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  return Object.entries(groupBy(currentData.stories, (row) => row.title)).map(([title, changes], index) => (
    <DecidedComponent
      key={title}
      title={title}
      changes={changes}
      kind={changes[0]!.kind}
      runId={id}
      review={review}
      startsOpen={from + index === 0 || (Boolean(text) && from + index < 4)}
    />
  ))
}
