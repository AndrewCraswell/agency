import { makeStyles, tokens } from "@fluentui/react-components"

export const useNotificationsStyles = makeStyles({
  header: { display: "flex", alignItems: "center", gap: "8px", flex: "none", padding: "12px 12px 8px 16px" },
  title: { flex: "1", minWidth: "0", outlineStyle: "none" },
  name: { margin: "0" },
  content: {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    // Otherwise, it is white in the dark theme, too.
    scrollbarColor: `${tokens.colorNeutralStrokeAccessible} transparent`
  }
})
