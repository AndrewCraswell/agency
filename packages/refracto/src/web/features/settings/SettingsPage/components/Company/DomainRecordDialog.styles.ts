import { makeStyles, tokens } from "@fluentui/react-components"

export const useDomainRecordDialogStyles = makeStyles({
  surface: { width: "min(560px, calc(100vw - 32px))" },
  content: { display: "grid", gap: "16px" },
  state: { display: "flex", alignItems: "center", gap: "10px" },
  copy: { whiteSpace: "nowrap" },
  done: { flex: "none", color: tokens.colorStatusSuccessForeground1 }
})
