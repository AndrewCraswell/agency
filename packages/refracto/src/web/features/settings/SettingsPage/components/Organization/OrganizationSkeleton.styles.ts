import { makeStyles } from "@fluentui/react-components"

export const useOrganizationSkeletonStyles = makeStyles({
  cards: { display: "grid", gap: "inherit" },
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", minHeight: "64px" },
  words: { display: "grid", gap: "8px", minWidth: "0" }
})
