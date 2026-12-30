import { makeStyles, tokens } from "@fluentui/react-components"

export const useStartRunDialogStyles = makeStyles({
  surface: { maxWidth: "480px" },
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px" },
  commit: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    boxSizing: "border-box",
    minHeight: "60px",
    padding: "10px 12px",
    borderRadius: tokens.borderRadiusXLarge,
    background: tokens.colorNeutralBackground2
  },
  picture: { flex: "none", width: "32px", borderRadius: tokens.borderRadiusCircular },
  words: { display: "grid", flex: "1", minWidth: "0", gap: "2px", overflowWrap: "anywhere" },
  button: { flex: "none", whiteSpace: "nowrap" }
})
