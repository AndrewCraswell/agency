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
  progress: { display: "grid", gap: "12px", maxWidth: "560px" },
  title: { margin: "0" },
  status: { color: tokens.colorNeutralForeground2 },
  card: { borderRadius: tokens.borderRadiusXLarge, overflow: "hidden" }
})
