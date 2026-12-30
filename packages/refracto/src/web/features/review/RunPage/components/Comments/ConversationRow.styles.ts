import { makeStyles, tokens } from "@fluentui/react-components"

export const useConversationRowStyles = makeStyles({
  row: {
    display: "flex",
    alignItems: "start",
    gap: "12px",
    padding: "10px",
    position: "relative",
    borderRadius: tokens.borderRadiusLarge,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  inside: { padding: "8px 10px 8px 20px" },
  middle: { alignItems: "center" },
  picture: { display: "flex", position: "relative", marginRight: "4px" },
  author: { position: "absolute", right: "-6px", bottom: "-6px" },
  words: { display: "grid", gap: "1px", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  heading: { display: "flex", alignItems: "start", justifyContent: "space-between", gap: "8px" },
  subject: { minWidth: "0" },
  title: { fontWeight: tokens.fontWeightSemibold },
  subtitle: { color: tokens.colorNeutralForeground2 },
  // As high as the first line of the title.
  end: { display: "flex", alignItems: "center", flex: "none", height: tokens.lineHeightBase300 },
  text: {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: "2",
    overflow: "hidden",
    color: tokens.colorNeutralForeground2
  },
  unread: { color: tokens.colorNeutralForeground1 },
  chevron: { flex: "none", color: tokens.colorNeutralForeground3 }
})
