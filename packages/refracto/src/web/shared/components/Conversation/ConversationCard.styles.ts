import { makeStyles, tokens } from "@fluentui/react-components"

export const useConversationCardStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)" },
  heading: { display: "flex", alignItems: "center", gap: "8px", padding: "10px 10px 10px 16px" },
  title: { minWidth: "0", margin: "0" },
  messages: {
    maxHeight: "320px",
    padding: "12px 16px 4px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  line: { borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  reply: { padding: "12px 16px 16px" }
})
