import { Caption1Strong, mergeClasses, SearchBox } from "@fluentui/react-components"
import { useDebouncedValue } from "@mantine/hooks"
import { useEffect, useRef, useState, type ReactNode } from "react"
import type { StorySearch, StoryRow } from "../../../../../../review/model.ts"
import { REVIEW_GROUPS } from "../../../../../../review/storyGroups.ts"
import { useGetLinesQuery } from "../../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { usePictureListStyles } from "../../../../../shared/components/PictureList/PictureList.styles.ts"
import { PictureListItems } from "../../../../../shared/components/PictureList/PictureListItems.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { WindowedPages, PagePlaceholder } from "../../../../../shared/components/WindowedPages.tsx"
import { capitalize } from "../../../../../shared/format.ts"
import { statusOfBlock } from "../../../../../shared/state/review.ts"
import { GROUP_LABELS } from "../../../useReview.ts"
import { SkippedList } from "../SkippedList.tsx"
import type { ChangeListProps } from "./ChangeList.tsx"
import { DecidedLines } from "./DecidedLines.tsx"

type ReviewLinesProps = ChangeListProps & { footer: ReactNode }

const PAGE = 32

export function ReviewLines(props: ReviewLinesProps) {
  const { run, current, review, selection, footer } = props
  const classes = usePictureListStyles()
  const [value, setValue] = useState("")
  const [text] = useDebouncedValue(value.trim(), 180)
  const search = { ...review.edits, text, count: 1, from: 0, locate: current.id }
  const { currentData: data, error, isFetching, refetch } = useGetLinesQuery({ id: run.id, search })
  const groups = data?.groups
  const parent = useRef<HTMLDivElement>(null)
  useEffect(() => {
    parent.current?.scrollTo(0, 0)
  }, [text])

  return (
    <nav aria-label="Changes" className={classes.root}>
      <div className={classes.search}>
        <SearchBox
          className={classes.searchBox}
          aria-label="Find a change"
          placeholder="Find a change"
          value={value}
          onChange={(_, next) => setValue(next.value)}
        />
      </div>
      <div ref={parent} className={mergeClasses(classes.list, !selection.changes.length && classes.quiet)}>
        {error && <LoadError subject="Changes" error={error} isRetrying={isFetching} onRetry={refetch} />}
        {!data && !error && <PagePlaceholder height={448} />}
        {groups && !Object.values(groups).some(Boolean) && <Quiet className={classes.empty}>Nothing matches</Quiet>}
        {groups &&
          REVIEW_GROUPS.map((group) => {
            const count = groups[group]
            const label = `group-${group}`
            const currentIndex = data.position?.group === group ? data.position.index : undefined

            return (
              count > 0 && (
                <div key={group} className={classes.group}>
                  <Caption1Strong as="h2" id={label} className={classes.heading}>
                    {GROUP_LABELS[group]}
                  </Caption1Strong>
                  {group === "done" && !text ? (
                    <DecidedLines changes={[]} review={review} totals={review.counts} />
                  ) : (
                    <WindowedPages
                      key={text}
                      count={count}
                      starts={data.pages?.[group]}
                      current={currentIndex}
                      pageSize={PAGE}
                      estimate={(length) => length * 58}
                      render={(from, length, height) => (
                        <LinePage
                          {...props}
                          height={height}
                          label={label}
                          search={{ ...review.edits, text, group, from, count: length }}
                        />
                      )}
                    />
                  )}
                </div>
              )
            )
          })}
        {!text && run.overview?.notCaptured && <SkippedList run={run.overview} />}
      </div>
      {footer && <div className={classes.footer}>{footer}</div>}
    </nav>
  )
}

function LinePage({
  run,
  current,
  review,
  actions,
  selection,
  search,
  label,
  height
}: ChangeListProps & { search: StorySearch; label: string; height: number }) {
  const { currentData: data, error, isFetching, refetch } = useGetLinesQuery({ id: run.id, search })
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const link = container.current?.querySelector("[aria-current=page]")

    if (link) {
      link.scrollIntoView({ block: "nearest" })
    }
  }, [current.id, data])

  if (error) {
    return <LoadError subject="Changes" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!data) {
    return <PagePlaceholder height={height} />
  }

  function entry(row: StoryRow) {
    const { id, title, kind, subtitle, picture, verdict, block } = row

    const status = verdict ? (
      <StatusIcon status={verdict === "approved" ? "passed" : "failed"} aria-label={capitalize(verdict)} />
    ) : (
      block && <StatusIcon status={statusOfBlock(block)} aria-label={block.label} />
    )

    return {
      id,
      title,
      kind,
      subtitle,
      picture,
      status,
      isCurrent: id === current.id,
      address: actions.rowAddress(id, row.waiting[0]),
      ...(review.isLive && (row.waiting.length || row.group === "flaky") && { selection: selection.describeRow(id) })
    }
  }

  return (
    <div ref={container}>
      <PictureListItems
        labelledBy={label}
        isBundled={!search.text && data.groups[search.group!] > 12}
        items={data.stories.map(entry)}
      />
    </div>
  )
}
