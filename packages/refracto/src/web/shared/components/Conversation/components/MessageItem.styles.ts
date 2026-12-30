import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../surfaces.ts"

export const useMessageItemStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", gap: "0 10px" },
  body: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "2px" },
  heading: { display: "flex", alignItems: "center", gap: "8px", minHeight: "24px", overflowWrap: "anywhere" },
  age: { flex: "1", whiteSpace: "nowrap" },
  tools: { display: "flex", alignItems: "center", gap: "2px", flex: "none", marginRight: "-4px" },
  tool: { color: tokens.colorNeutralForeground3 },
  text: { overflowWrap: "anywhere", whiteSpace: "pre-line" },
  editor: { paddingTop: "4px" },
  picture: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    maxWidth: "200px",
    height: "112px",
    marginTop: "6px",
    borderRadius: tokens.borderRadiusLarge,
    background: PLAIN_TINT
  },
  image: {
    maxWidth: "176px",
    maxHeight: "92px",
    borderRadius: tokens.borderRadiusSmall,
    boxShadow: tokens.shadow4
  },
  reactions: { marginTop: "6px" },
  told: { marginTop: "2px" }
})
