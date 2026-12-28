import { makeStyles, tokens } from "@fluentui/react-components"

export const useRecordFactsStyles = makeStyles({
  facts: {
    margin: "0",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    "& > * + *": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  fact: { display: "flex", alignItems: "center", gap: "12px", minHeight: "44px", padding: "4px 6px 4px 16px" },
  term: { flex: "none", width: "56px" },
  value: {
    flex: "1",
    minWidth: "0",
    margin: "0",
    fontFamily: tokens.fontFamilyMonospace,
    overflowWrap: "anywhere"
  },
  copy: { flex: "none", margin: "0" }
})
