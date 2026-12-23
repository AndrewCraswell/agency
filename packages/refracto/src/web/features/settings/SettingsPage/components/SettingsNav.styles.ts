import { makeStyles, tokens } from "@fluentui/react-components"

export const useSettingsNavStyles = makeStyles({
  place: { width: "248px", flex: "none", minHeight: "0" },
  nav: {
    width: "100%",
    height: "100%",
    padding: "4px 0 24px 24px",
    boxSizing: "border-box",
    gap: "2px",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    backgroundColor: "transparent"
  },
  heading: { margin: "0 0 10px 8px", fontWeight: tokens.fontWeightRegular },
  nextHeading: { marginTop: "28px" },
  // It keeps its height while the name is on its way.
  name: { minHeight: "20px", maxWidth: "164px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  item: {
    minHeight: "40px",
    alignItems: "center",
    position: "relative",
    gap: "12px",
    paddingInlineStart: "14px",
    backgroundColor: "transparent",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    ":active": { backgroundColor: tokens.colorNeutralBackground1Pressed },
    "::after": { left: "0", marginInlineStart: "0" }
  },
  openItem: {
    backgroundColor: tokens.colorNeutralBackground1Selected,
    fontWeight: tokens.fontWeightSemibold,
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Selected }
  }
})
