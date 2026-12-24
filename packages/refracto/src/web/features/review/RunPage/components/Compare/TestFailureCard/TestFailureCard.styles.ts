import { makeStyles, tokens } from "@fluentui/react-components"

export const useTestFailureCardStyles = makeStyles({
  card: { display: "block", padding: "0" },
  header: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", padding: "12px 16px" },
  icon: { flex: "none" },
  title: { flex: "1 1 160px", margin: "0", minWidth: "0", overflowWrap: "anywhere" },
  file: {
    // Lines up its text, not the space around it.
    margin: "0 -8px",
    flex: "none",
    color: tokens.colorBrandForegroundLink,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightRegular
  },
  values: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
    gap: "12px",
    margin: "0",
    padding: "0 16px 12px"
  },
  value: {
    display: "grid",
    alignContent: "start",
    gap: "2px",
    padding: "8px 12px",
    borderRadius: tokens.borderRadiusMedium
  },
  expected: {
    background: tokens.colorStatusSuccessBackground1,
    "& dt": { color: tokens.colorStatusSuccessForeground1 }
  },
  received: {
    background: tokens.colorStatusDangerBackground1,
    "& dt": { color: tokens.colorStatusDangerForeground1 }
  },
  text: { margin: "0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
  log: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    padding: "12px 16px",
    background: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase300,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere"
  },
  problem: { color: tokens.colorStatusDangerForeground1 },
  place: { paddingLeft: "4ch", color: tokens.colorNeutralForeground2 },
  rest: { color: tokens.colorNeutralForeground3 }
})
