import { useMediaQuery } from "@mantine/hooks"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { COVERING_QUERY } from "../../shared/media.ts"

export type CommentsPanel = ReturnType<typeof useCommentsPanel>

/**
 * Whether the comments show beside the page, and which conversation is open. A conversation always opens in the panel,
 * wherever people open it from. The address keeps both, so that a link opens the same thing.
 */
export function useCommentsPanel() {
  const isCovering = useMediaQuery(COVERING_QUERY, false, { getInitialValueInEffect: false })

  const [{ comments, comment }, setAddress] = useQueryStates({
    comments: parseAsStringLiteral(["open"]),
    comment: parseAsString
  })

  const isOpen = comments === "open" || comment !== null

  return {
    isOpen,
    /** The panel hides the page while it is open. */
    isCovering,
    openId: comment,
    /** Opens the panel with one conversation, or with all of them. */
    show: (id: string | null = null) => void setAddress({ comments: "open", comment: id }),
    close: () => void setAddress({ comments: null, comment: null }),
    /** Keeps the panel open on the next page of the same run. */
    search: isOpen ? ({ comments: "open" } as const) : {}
  }
}
