import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../../../shared/surfaces.ts"

/** From here, the price has a place of its own at the end of the card. */
const WIDE_CARD = "@media (min-width: 381px)"

export const useCapturePlacesStyles = makeStyles({
  choices: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px" },
  icon: {
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    borderRadius: tokens.borderRadiusLarge,
    background: PLAIN_TINT,
    color: tokens.colorBrandForeground1
  },
  price: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: "6px",
    [WIDE_CARD]: { display: "grid", justifyItems: "end" }
  }
})
