import { makeStyles, tokens } from "@fluentui/react-components"

export const useMagnifierStyles = makeStyles({
  lens: {
    position: "absolute",
    width: "184px",
    height: "184px",
    borderRadius: "50%",
    overflow: "hidden",
    boxShadow: `0 0 0 4px ${tokens.colorNeutralBackground1}, ${tokens.shadow28}`,
    pointerEvents: "none",
    zIndex: 5
  },
  side: { position: "absolute", inset: "0" },
  picture: { position: "absolute" },
  divider: {
    position: "absolute",
    left: "91px",
    top: "0",
    bottom: "0",
    width: "2px",
    background: "#fff",
    boxShadow: "0 0 0 1px rgba(0, 0, 0, .45), 0 0 8px rgba(0, 0, 0, .25)"
  }
})
