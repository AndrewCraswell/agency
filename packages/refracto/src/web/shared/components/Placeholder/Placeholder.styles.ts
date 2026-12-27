import { makeStyles, tokens } from "@fluentui/react-components"
import { PLAIN_TINT } from "../../surfaces.ts"

export const usePlaceholderStyles = makeStyles({
  root: {
    display: "grid",
    // Without it, a picture that is wider than a phone widens the column.
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "24px",
    justifyItems: "center",
    alignContent: "center",
    textAlign: "center",
    padding: "24px 40px 72px",
    flex: "1"
  },
  small: { gap: "12px", padding: "24px" },
  /* The tile sets the size, because most Fluent icons are drawn for one size and ignore a font size. */
  icon: {
    display: "grid",
    placeItems: "center",
    width: "72px",
    height: "72px",
    borderRadius: tokens.borderRadius3XLarge,
    background: PLAIN_TINT,
    color: tokens.colorBrandForeground1,
    "& svg": { width: "36px", height: "36px" }
  },
  smallIcon: { width: "48px", height: "48px", "& svg": { width: "24px", height: "24px" } },
  failedIcon: {
    background: `linear-gradient(135deg, ${tokens.colorStatusDangerBackground1}, color-mix(in srgb, ${tokens.colorStatusDangerBackground2} 45%, ${tokens.colorStatusDangerBackground1}))`,
    color: tokens.colorStatusDangerForeground1
  },
  words: { display: "grid", gap: "6px", justifyItems: "center", maxWidth: "420px" },
  title: { margin: "0", textWrap: "balance" },
  text: { color: tokens.colorNeutralForeground2, textWrap: "balance" },
  actions: { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "12px" }
})
