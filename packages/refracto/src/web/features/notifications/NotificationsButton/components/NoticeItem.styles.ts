import { makeStyles, tokens } from "@fluentui/react-components"

export const noticeItemClassNames = { dot: "refracto-notice-dot", button: "refracto-notice-button" }

const { dot, button } = noticeItemClassNames

export const useNoticeItemStyles = makeStyles({
  item: {
    display: "flex",
    alignItems: "start",
    gap: "12px",
    padding: "10px 12px",
    position: "relative",
    borderRadius: tokens.borderRadiusMedium,
    ":hover": { background: tokens.colorNeutralBackground1Hover },
    [`& .${button}`]: { opacity: 0 },
    [`&:hover .${button}, & .${button}:focus-visible`]: { opacity: 1 },
    [`&:hover .${dot}, &:has(.${button}:focus-visible) .${dot}`]: { opacity: 0 }
  },
  words: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  unread: { fontWeight: tokens.fontWeightSemibold },
  text: { color: tokens.colorNeutralForeground2 },
  /** Enough to know what it is about. The rest is one click away. */
  comment: { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" },
  /** Holds the dot, or the button that takes its place. */
  end: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "24px",
    "& > *": { gridArea: "1 / 1" }
  },
  // The link of the row lies over everything else.
  button: { zIndex: 1 }
})
