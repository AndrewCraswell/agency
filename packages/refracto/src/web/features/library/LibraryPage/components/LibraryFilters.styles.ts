import { makeStyles, tokens } from "@fluentui/react-components"

export const useLibraryFiltersStyles = makeStyles({
  bar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    "@media (max-width: 760px)": { flexWrap: "wrap", paddingBottom: "8px" }
  },
  tabs: { marginLeft: "-10px", "@media (max-width: 760px)": { flexWrap: "wrap" } },
  tools: { display: "flex", alignItems: "center", gap: "8px" },
  search: { width: "220px" },
  kinds: { flexWrap: "wrap", rowGap: "8px" },
  loadingKinds: { display: "flex", flexWrap: "wrap", gap: "8px" },
  kind: { height: "32px", borderRadius: tokens.borderRadiusCircular }
})
