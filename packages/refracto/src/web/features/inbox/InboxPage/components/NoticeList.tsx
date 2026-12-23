import { mergeClasses, Tab, TabList } from "@fluentui/react-components"
import { MailInbox48Regular } from "@fluentui/react-icons"
import type { Notice } from "../../../../../review/model.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { useNow } from "../../../../shared/hooks/useNow.ts"
import { groupNotices, NOTICE_FILTERS, type NoticeFilter } from "../InboxPage.utils.ts"
import { NoticeGroup } from "./NoticeGroup.tsx"
import { useNoticeListStyles } from "./NoticeList.styles.ts"

export interface NoticeListProps {
  notices: readonly Notice[]
  currentId: string | undefined
  filter: NoticeFilter
  onFilterChange: (filter: NoticeFilter) => void
}

const names: Record<NoticeFilter, string> = {
  all: "All",
  unread: "Unread",
  mentions: "Mentions",
  reviews: "Reviews"
}

export function NoticeList({ notices, currentId, filter, onFilterChange }: NoticeListProps) {
  const classes = useNoticeListStyles()
  const now = useNow()
  const isEmpty = notices.length === 0

  return (
    <section aria-label="Messages" className={mergeClasses(classes.root, isEmpty && classes.empty)}>
      <TabList
        selectedValue={filter}
        className={classes.tabs}
        onTabSelect={(_, { value }) => onFilterChange(NOTICE_FILTERS.find((known) => known === value) ?? "all")}
      >
        {NOTICE_FILTERS.map((value) => (
          <Tab key={value} value={value}>
            {names[value]}
          </Tab>
        ))}
      </TabList>
      <div className={classes.groups}>
        {isEmpty && (
          <Placeholder
            icon={<MailInbox48Regular />}
            title={filter === "unread" ? "You’ve read everything" : "Nothing here"}
          />
        )}
        {groupNotices(notices, now).map((group) => (
          <NoticeGroup key={group.id} group={group} currentId={currentId} now={now} />
        ))}
      </div>
    </section>
  )
}
