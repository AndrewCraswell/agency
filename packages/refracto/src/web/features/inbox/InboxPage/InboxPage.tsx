import { Button } from "@fluentui/react-components"
import { MailCheckmark20Regular, MailInbox32Regular, MailInboxCheckmark28Regular } from "@fluentui/react-icons"
import { useDocumentTitle, useMediaQuery } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useEffect } from "react"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetNoticesQuery, useSetNoticesUnreadMutation } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { useSave } from "../../../shared/hooks/useSave.ts"
import { NARROW_QUERY } from "../inboxMedia.ts"
import { InboxSettingsButton } from "./components/InboxSettingsButton.tsx"
import { InboxSkeleton } from "./components/InboxSkeleton.tsx"
import { NoticeDetails } from "./components/NoticeDetails.tsx"
import { NoticeList } from "./components/NoticeList.tsx"
import { useInboxPageStyles } from "./InboxPage.styles.ts"
import { filterNotices, NOTICE_FILTERS } from "./InboxPage.utils.ts"

/** What others want from this person: mentions, answers, and reviews, each with the picture it is about. */
export function InboxPage() {
  const classes = useInboxPageStyles()
  const { noticeId } = useParams({ strict: false })
  const runsLink = usePageLink({ to: "/runs" })
  const save = useSave()
  const isNarrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false })
  const [filter, setFilter] = useQueryState("show", parseAsStringLiteral(NOTICE_FILTERS).withDefault("all"))
  const { data: notices, error, isFetching, refetch } = useGetNoticesQuery()
  const [setNoticesUnread] = useSetNoticesUnreadMutation()
  const opened = notices?.find(({ id }) => id === noticeId)
  const newId = opened?.isUnread ? opened.id : null
  useDocumentTitle("Inbox - Refracto")

  useEffect(() => {
    if (newId) {
      // If this fails, the message only stays marked as new, so nobody has to hear about it.
      void setNoticesUnread({ ids: [newId], isUnread: false })
    }
  }, [newId, setNoticesUnread])

  if (error && !notices) {
    const { isNotImplemented, message } = describeError(error)

    return (
      <Page title="Inbox" scope={null} actions={!isNotImplemented && <InboxSettingsButton />}>
        {isNotImplemented ? (
          <Placeholder icon={<MailInbox32Regular />} title={message}>
            It needs people to sign in first.
          </Placeholder>
        ) : (
          <LoadError
            subject="Your inbox"
            comfort="Nothing is lost."
            error={error}
            isRetrying={isFetching}
            onRetry={refetch}
          />
        )}
      </Page>
    )
  }

  if (!notices) {
    return (
      <Page title="Inbox" scope={null} actions={<InboxSettingsButton />}>
        <InboxSkeleton />
      </Page>
    )
  }

  if (notices.length === 0) {
    return (
      <Page title="Inbox" scope={null} actions={<InboxSettingsButton />}>
        <Placeholder
          icon={<MailInboxCheckmark28Regular />}
          title="You’re all caught up"
          actions={
            <Button as="a" appearance="primary" {...runsLink}>
              Open runs
            </Button>
          }
        >
          When someone mentions you, answers you or asks for a review, it shows up here.
        </Placeholder>
      </Page>
    )
  }

  if (isNarrow && opened) {
    return (
      <div className={classes.alone}>
        <NoticeDetails key={opened.id} isAlone notice={opened} />
      </div>
    )
  }

  const unreadIds = notices.filter(({ isUnread }) => isUnread).map(({ id }) => id)
  const listed = filterNotices(notices, filter, noticeId)
  const current = isNarrow ? undefined : (opened ?? listed[0])

  return (
    <Page
      title="Inbox"
      scope={null}
      actions={
        <>
          {unreadIds.length > 0 && (
            <Button
              icon={<MailCheckmark20Regular />}
              onClick={() =>
                save("Your messages weren’t marked as read", () =>
                  setNoticesUnread({ ids: unreadIds, isUnread: false }).unwrap()
                )
              }
            >
              Mark all as read
            </Button>
          )}
          <InboxSettingsButton />
        </>
      }
    >
      <div className={classes.body}>
        <NoticeList notices={listed} currentId={current?.id} filter={filter} onFilterChange={setFilter} />
        {current && <NoticeDetails key={current.id} notice={current} />}
      </div>
    </Page>
  )
}
