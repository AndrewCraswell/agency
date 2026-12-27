import { makeStyles } from "@fluentui/react-components"

/** From here, the price has a place of its own at the end of the card. */
const WIDE_CARD = "@media (min-width: 381px)"

export const useCapturePlacesStyles = makeStyles({
  choices: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px" },
  price: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: "6px",
    [WIDE_CARD]: { display: "grid", justifyItems: "end" }
  }
})
