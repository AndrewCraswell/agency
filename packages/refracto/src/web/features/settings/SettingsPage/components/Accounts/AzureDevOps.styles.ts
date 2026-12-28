import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../../../shared/surfaces.ts"

export const useAzureDevOpsStyles = makeStyles({
  card: { padding: "16px 20px", borderRadius: tokens.borderRadiusXLarge },
  row: { display: "flex", alignItems: "center", gap: "20px" },
  logo: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "48px",
    height: "48px",
    borderRadius: tokens.borderRadiusXLarge,
    background: PLAIN_TINT,
    color: tokens.colorBrandForeground1
  },
  name: { flex: "1", minWidth: "0", margin: "0" }
})
