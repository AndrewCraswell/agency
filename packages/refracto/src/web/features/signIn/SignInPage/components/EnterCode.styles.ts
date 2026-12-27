import { makeStyles, tokens } from "@fluentui/react-components"

export const useEnterCodeStyles = makeStyles({
  form: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "24px" },
  buttons: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px" },
  main: { gridColumn: "1 / -1" },
  again: { display: "flex", alignItems: "baseline", gap: "8px", color: tokens.colorNeutralForeground2 }
})
