import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useConnectCodeStyles = makeStyles({
  root: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 960px)",
    justifyContent: "center",
    alignContent: "center",
    gap: "24px",
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    padding: "32px 40px 72px",
    [PHONE]: { alignContent: "start", padding: "24px 16px 32px" }
  },
  title: { margin: "0" },
  hosts: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))",
    gap: "24px",
    [PHONE]: { gap: "16px" }
  },
  facts: {
    display: "flex",
    flexWrap: "wrap",
    gap: "12px 40px",
    margin: "0",
    padding: "0",
    listStyleType: "none",
    color: tokens.colorNeutralForeground2
  },
  fact: { display: "flex", alignItems: "center", gap: "8px" },
  factIcon: { display: "grid", color: tokens.colorBrandForeground1 }
})
