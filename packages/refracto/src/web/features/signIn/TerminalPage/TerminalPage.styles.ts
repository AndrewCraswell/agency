import { makeStyles, tokens } from "@fluentui/react-components"

export const useTerminalPageStyles = makeStyles({
  form: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "24px" },
  buttons: { display: "grid", gap: "12px" },
  done: { color: tokens.colorStatusSuccessForeground1 }
})
