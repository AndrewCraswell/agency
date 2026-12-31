import { Button } from "@fluentui/react-components"
import { useDebouncedValue } from "@mantine/hooks"
import { plural } from "../../../../../plural.ts"
import { useGetFirstComponentsQuery } from "../../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { PictureCard } from "../../../../shared/components/PictureCard/PictureCard.tsx"
import { WindowedPages, PagePlaceholder } from "../../../../shared/components/WindowedPages.tsx"
import { GRID } from "./PictureGrid.tsx"

const PAGE = 20

export function FirstGrid({ id, filter, onClear }: { id: string; filter: string; onClear: () => void }) {
  const [text] = useDebouncedValue(filter.trim(), 180)
  const { currentData, error, isFetching, refetch } = useGetFirstComponentsQuery({ id, text, from: 0, count: PAGE })

  if (error) {
    return <LoadError subject="These pictures" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={500} />
  }

  if (!currentData.total) {
    return (
      <div>
        No components match <Button onClick={onClear}>Show all</Button>
      </div>
    )
  }

  return (
    <WindowedPages
      key={text}
      count={currentData.total}
      pageSize={PAGE}
      estimate={(n, width) => Math.ceil(n / Math.min(5, Math.max(1, Math.floor((width + 20) / 240)))) * 244}
      render={(from, _, height) => <FirstPage id={id} text={text} from={from} height={height} />}
    />
  )
}

function FirstPage({ id, text, from, height }: { id: string; text: string; from: number; height: number }) {
  const { currentData, error, isFetching, refetch } = useGetFirstComponentsQuery({ id, text, from, count: PAGE })

  if (error) {
    return <LoadError subject="These pictures" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  return (
    <div style={{ paddingBottom: 20 }}>
      <CardGrid {...GRID}>
        {currentData.items.map(({ name, kind, storyCount, picture, storyId }) => (
          <PictureCard
            key={name}
            name={name}
            kind={kind}
            picture={picture}
            fact={plural(storyCount, "story", "stories")}
            address={{ to: "/runs/$runId/$changeId", params: { runId: id, changeId: storyId } }}
          />
        ))}
      </CardGrid>
    </div>
  )
}
