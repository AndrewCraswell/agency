import { makeStyles, tokens } from "@fluentui/react-components"

const section = { display: "grid", gap: "18px" } as const

export const useSettingsSkeletonStyles = makeStyles({
  sections: { display: "grid", gap: "40px" },
  section,
  nextSection: { ...section, opacity: "0.6" },
  cards: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))", gap: "14px" },
  card: { height: "160px", borderRadius: tokens.borderRadiusXLarge },
  rows: { height: "196px", borderRadius: tokens.borderRadiusXLarge }
})
