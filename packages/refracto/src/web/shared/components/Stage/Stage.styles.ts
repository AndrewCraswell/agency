import { makeStyles, tokens } from "@fluentui/react-components"
import { LIGHT_TABLE } from "../../surfaces.ts"

export const useStageStyles = makeStyles({
  stage: {
    display: "flex",
    position: "relative",
    flex: "1",
    minWidth: "0",
    minHeight: "0",
    background: LIGHT_TABLE,
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: `inset 0 0 0 1px ${tokens.colorNeutralStroke3}`,
    overflow: "hidden",
    userSelect: "none",
    containerType: "inline-size"
  },
  loading: { position: "absolute", inset: "0", display: "grid", placeItems: "center" }
})
