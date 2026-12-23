import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmailTopicsStyles = makeStyles({
  card: { gap: "0", padding: "4px 20px", borderRadius: tokens.borderRadiusXLarge },
  list: { margin: "0", padding: "0", listStyleType: "none" },
  item: { padding: "4px 0", "& + &": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` } },
  // The color reaches past the text on both sides, and the text stays in line with the rest of the page.
  topic: {
    margin: "0 -12px",
    padding: "0 12px",
    borderRadius: tokens.borderRadiusMedium,
    transitionProperty: "background-color",
    transitionDuration: tokens.durationFaster
  },
  shownTopic: { backgroundColor: tokens.colorNeutralBackground1Hover },
  switch: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "calc(100% + 16px)",
    minHeight: "48px",
    margin: "0 -8px"
  }
})
