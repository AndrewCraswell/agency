import { makeStyles, tokens } from "@fluentui/react-components"
import { LIGHT_TABLE } from "../../../../../shared/surfaces.ts"

export const useEmailPreviewStyles = makeStyles({
  table: {
    display: "grid",
    placeItems: "center",
    minHeight: "520px",
    padding: "36px 0",
    boxSizing: "border-box",
    borderRadius: tokens.borderRadius3XLarge,
    background: LIGHT_TABLE,
    overflow: "hidden"
  }
})
