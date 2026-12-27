import { makeStyles, tokens } from "@fluentui/react-components"
import { tintOf } from "../../../../../shared/surfaces.ts"

export const useAskSomeoneElseStyles = makeStyles({
  surface: { maxWidth: "600px" },
  picture: {
    display: "grid",
    placeItems: "center",
    height: "144px",
    marginBottom: tokens.spacingVerticalXXL,
    borderRadius: tokens.borderRadiusXLarge,
    background: tintOf("navigation"),
    color: tokens.colorNeutralForeground2
  },
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "20px", paddingBottom: "20px" },
  people: { display: "grid", gap: "16px", margin: "0", padding: "0", listStyleType: "none" },
  person: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px" },
  button: { flex: "none", whiteSpace: "nowrap" }
})
