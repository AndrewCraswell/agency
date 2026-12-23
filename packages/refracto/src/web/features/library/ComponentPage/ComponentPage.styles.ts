import { makeStyles, tokens } from "@fluentui/react-components"

export const useComponentPageStyles = makeStyles({
  loading: { flex: "1", padding: "32px" },
  title: { margin: "0" },
  facts: { color: tokens.colorNeutralForeground2 },
  tabs: {
    flex: "none",
    padding: "0 14px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`
  }
})
