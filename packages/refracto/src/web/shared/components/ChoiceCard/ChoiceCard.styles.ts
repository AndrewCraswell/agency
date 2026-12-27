import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../surfaces.ts"

/** The title needs the whole width here, so whatever is at the end goes below it. */
const NARROWEST = "@media (max-width: 380px)"

export const useChoiceCardStyles = makeStyles({
  card: {
    boxSizing: "border-box",
    width: "100%",
    minHeight: "70px",
    alignItems: "center",
    paddingLeft: "8px",
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusLarge,
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  chosen: {
    border: `1px solid ${tokens.colorCompoundBrandStroke}`,
    boxShadow: `0 0 0 1px ${tokens.colorCompoundBrandStroke}`
  },
  labelSlot: { flex: "1", minWidth: "0", alignSelf: "stretch", display: "flex", alignItems: "center" },
  label: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    columnGap: "12px",
    flex: "1",
    minWidth: "0",
    padding: "8px 8px 8px 0",
    color: tokens.colorNeutralForeground1
  },
  icon: {
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    borderRadius: tokens.borderRadiusLarge,
    background: PLAIN_TINT,
    color: tokens.colorBrandForeground1
  },
  words: { display: "grid", minWidth: "0", overflowWrap: "anywhere" },
  end: { [NARROWEST]: { gridColumn: "2" } }
})
