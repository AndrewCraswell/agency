import { Body1, Button, Spinner } from "@fluentui/react-components"
import { useNoticeListStyles } from "./NoticeList.styles.ts"

export interface MoreNoticesProps {
  isLoading: boolean
  hasFailed: boolean
  onLoad: () => void
}

/** The end of a list that goes on. */
export function MoreNotices({ isLoading, hasFailed, onLoad }: MoreNoticesProps) {
  const classes = useNoticeListStyles()

  if (isLoading) {
    return (
      <div className={classes.more}>
        <Button disabledFocusable appearance="transparent" icon={<Spinner size="tiny" aria-hidden />}>
          Loading
        </Button>
      </div>
    )
  }

  return (
    <div className={classes.more}>
      {hasFailed && <Body1 role="alert">Older notifications didn’t load</Body1>}
      <Button onClick={onLoad}>{hasFailed ? "Try again" : "Load more"}</Button>
    </div>
  )
}
