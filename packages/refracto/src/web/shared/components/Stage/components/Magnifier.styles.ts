import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../surfaces.ts"

export const useMagnifierStyles = makeStyles({
  lens: {
    position: "absolute",
    borderRadius: "50%",
    overflow: "hidden",
    background: tokens.colorNeutralBackground3,
    boxShadow: `0 0 0 4px ${tokens.colorNeutralBackground1}, 0 0 0 5px ${fade(tokens.colorNeutralForeground1, 16)}, ${tokens.shadow28}`,
    pointerEvents: "none",
    zIndex: 5
  },
  sheet: { position: "absolute", boxShadow: `0 0 0 1px ${fade(tokens.colorNeutralForeground1, 8)}` }
})
