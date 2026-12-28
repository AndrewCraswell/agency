import { makeStyles, tokens } from "@fluentui/react-components"

export const useTerminalCardStyles = makeStyles({
  card: { gap: "0", padding: "0" },
  code: {
    padding: "28px 12px",
    textAlign: "center",
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeHero800,
    lineHeight: tokens.lineHeightHero800,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: "0.06em"
  },
  computer: { display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px" },
  icon: { flex: "none", color: tokens.colorNeutralForeground2 },
  name: { flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  system: { flex: "none", color: tokens.colorNeutralForeground2 }
})
