import { makeStyles, tokens } from "@fluentui/react-components"
import { LIGHT_TABLE } from "../../../../shared/surfaces.ts"

export const useLightTableStyles = makeStyles({
  table: {
    display: "grid",
    placeItems: "center",
    flex: "1",
    minHeight: "0",
    position: "relative",
    borderRadius: tokens.borderRadius2XLarge,
    background: LIGHT_TABLE,
    boxShadow: `inset 0 0 0 1px ${tokens.colorNeutralStroke3}`,
    overflow: "hidden"
  }
})
