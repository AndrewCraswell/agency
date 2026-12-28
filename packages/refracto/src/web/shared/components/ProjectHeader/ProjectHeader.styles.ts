import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectHeaderStyles = makeStyles({
  heading: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 12px" },
  title: { margin: "0" },
  facts: { display: "flex", flexWrap: "wrap", gap: "4px 20px", color: tokens.colorNeutralForeground2 },
  fact: { display: "inline-flex", alignItems: "center", gap: "6px" },
  // As high as the lines that they stand for, so that nothing moves when the project is there.
  loadingTitle: { display: "grid", alignContent: "center", height: tokens.lineHeightBase500 },
  loadingFacts: { display: "grid", alignContent: "center", height: tokens.lineHeightBase300 }
})
