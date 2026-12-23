import { makeStyles, tokens } from "@fluentui/react-components"

export const useModeScreenStyles = makeStyles({
  screen: {
    display: "grid",
    maxWidth: "84%",
    placeItems: "center",
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    // A gray that shows on screens of any color.
    boxShadow: `0 0 0 1px rgba(128, 128, 128, .3), ${tokens.shadow16}`,
    boxSizing: "border-box",
    overflow: "hidden"
  },
  upright: { placeItems: "start center" },
  spaceAbove: { paddingTop: "12px" },
  phone: { borderRadius: "8px" }
})
