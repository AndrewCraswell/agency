import { Caption1Strong, List, SearchBox, Tab, TabList } from "@fluentui/react-components"
import { CommentMultiple32Regular } from "@fluentui/react-icons"
import { useId, useState } from "react"
import type { Conversation, RunDetails } from "../../../../../../review/model.ts"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { bundleComments, groupComments, type CommentFilter } from "./Comments.utils.ts"
import { ConversationBundle } from "./ConversationBundle.tsx"
import { useConversationListStyles } from "./ConversationList.styles.ts"
import { ConversationRow } from "./ConversationRow.tsx"

export interface ConversationListProps {
  run: RunDetails
  conversations: readonly Conversation[]
  /** The change on screen, whose comments come first. */
  changeId?: string
  onOpen: (conversation: Conversation) => void
}

const SEARCHABLE_COUNT = 9

const NOTHING: Record<CommentFilter, string> = {
  open: "Everything is resolved",
  me: "Nobody is waiting for you here",
  resolved: "Nothing is resolved yet"
}

export function ConversationList({ run, conversations, changeId, onOpen }: ConversationListProps) {
  const classes = useConversationListStyles()
  const id = useId()
  const { me } = useMe()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<CommentFilter>("open")
  const groups = groupComments(run, conversations, { filter, search, meId: me?.id, changeId })
  // One group with an ordinary name needs no heading that people see.
  const isPlain = groups.length === 1 && groups[0]?.id === "rest"

  if (conversations.length === 0) {
    return (
      <div className={classes.empty}>
        <Placeholder isSmall icon={<CommentMultiple32Regular />} title="No comments yet">
          Press C on a picture to point at something.
        </Placeholder>
      </div>
    )
  }

  return (
    <>
      {conversations.length >= SEARCHABLE_COUNT && (
        <div className={classes.search}>
          <SearchBox
            placeholder="Find a comment"
            aria-label="Find a comment"
            value={search}
            className={classes.searchBox}
            onChange={(_, { value }) => setSearch(value)}
          />
        </div>
      )}
      <TabList
        size="small"
        aria-label="Which comments"
        selectedValue={filter}
        className={classes.tabs}
        onTabSelect={(_, { value }) => setFilter(value === "me" || value === "resolved" ? value : "open")}
      >
        <Tab value="open">Open</Tab>
        <Tab value="me">For you</Tab>
        <Tab value="resolved">Resolved</Tab>
      </TabList>
      <div className={classes.list}>
        {groups.length === 0 && (
          <Quiet className={classes.nothing}>{search.trim() ? "Nothing matches" : NOTHING[filter]}</Quiet>
        )}
        {groups.map((group) => (
          <div key={group.id} className={classes.group}>
            <Caption1Strong
              as="h3"
              id={`${id}${group.id}`}
              className={isPlain ? classes.hiddenHeading : classes.heading}
            >
              {group.label}
            </Caption1Strong>
            <List aria-labelledby={`${id}${group.id}`} navigationMode="items" className={classes.rows}>
              {bundleComments(group.conversations).map(([first, ...others]) => {
                if (!first) {
                  return null
                }

                return others.length > 0 ? (
                  <ConversationBundle
                    key={first.id}
                    run={run}
                    conversations={[first, ...others]}
                    startsOpen={first.place?.changeId === changeId}
                    onOpen={onOpen}
                  />
                ) : (
                  <ConversationRow key={first.id} run={run} conversation={first} onOpen={() => onOpen(first)} />
                )
              })}
            </List>
          </div>
        ))}
      </div>
    </>
  )
}
