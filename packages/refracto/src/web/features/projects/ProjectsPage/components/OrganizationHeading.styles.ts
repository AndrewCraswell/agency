import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../../shared/surfaces.ts"

export const useOrganizationHeadingStyles = makeStyles({
  heading: { display: "flex", alignItems: "center", gap: "12px", ":not(:nth-child(2))": { marginTop: "16px" } },
  tile: {
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    flex: "none",
    borderRadius: tokens.borderRadiusXLarge,
    background: PLAIN_TINT,
    color: tokens.colorBrandForeground1
  },
  name: { margin: "0", overflowWrap: "anywhere" }
})
