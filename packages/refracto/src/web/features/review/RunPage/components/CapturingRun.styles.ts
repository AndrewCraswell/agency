import { makeStyles, tokens } from "@fluentui/react-components"

export const useCapturingRunStyles = makeStyles({
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    gap: "32px",
    flex: "1",
    padding: "40px 32px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  heading: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px 40px" },
  progress: { display: "grid", gap: "12px", flex: "1 1 280px" },
  title: { margin: "0" },
  status: { color: tokens.colorNeutralForeground2 },
  card: { borderRadius: tokens.borderRadiusXLarge, overflow: "hidden" }
})
