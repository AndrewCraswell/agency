import { makeStyles, tokens } from "@fluentui/react-components"

export const usePinGroupStyles = makeStyles({
  surface: { width: "320px", padding: "8px", boxSizing: "border-box" },
  list: {
    maxHeight: "330px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  item: {
    display: "flex",
    alignItems: "start",
    gap: "12px",
    padding: "8px 10px",
    borderRadius: tokens.borderRadiusMedium,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  words: { display: "grid", flex: "1", minWidth: "0" },
  heading: { display: "flex", alignItems: "center", gap: "8px", overflowWrap: "anywhere" },
  age: { whiteSpace: "nowrap" }
})
