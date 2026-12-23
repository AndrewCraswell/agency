import { makeStyles, tokens } from "@fluentui/react-components"

export const useFailedRunStyles = makeStyles({
  content: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    gap: "20px",
    flex: "1",
    maxWidth: "860px",
    padding: "40px 32px",
    overflowY: "auto"
  },
  heading: { display: "flex", alignItems: "center", gap: "12px" },
  title: { margin: "0" },
  log: { gap: "4px", fontFamily: tokens.fontFamilyMonospace },
  line: {
    whiteSpace: "pre-wrap",
    color: tokens.colorNeutralForeground2,
    fontSize: "13px",
    lineHeight: "22px"
  },
  error: { color: tokens.colorPaletteRedForeground1 }
})
