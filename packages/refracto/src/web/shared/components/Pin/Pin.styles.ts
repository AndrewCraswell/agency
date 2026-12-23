import { makeStyles, tokens } from "@fluentui/react-components"

const sign = {
  position: "absolute",
  right: "-5px",
  top: "-5px",
  width: "16px",
  height: "16px",
  display: "grid",
  placeItems: "center",
  borderRadius: "50%",
  color: "#fff",
  boxShadow: "0 0 0 2px #fff"
} as const

/** The picture below can have any color, so every pin has a tint, a colored ring, and a white edge around that. */
const edge = (color: string) => `0 0 0 2px ${color}, 0 0 0 4px #fff, ${tokens.shadow8}`

export const usePinStyles = makeStyles({
  pin: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "5px",
    minWidth: "36px",
    height: "36px",
    padding: "4px",
    boxSizing: "border-box",
    borderRadius: "18px 18px 18px 3px",
    background: tokens.colorBrandBackground2,
    color: tokens.colorNeutralForeground1,
    boxShadow: edge(tokens.colorBrandStroke1)
  },
  turned: { borderRadius: "18px 18px 3px 18px" },
  several: { borderRadius: "18px" },
  blocking: {
    background: tokens.colorStatusWarningBackground1,
    boxShadow: edge(tokens.colorStatusWarningBorderActive)
  },
  resolved: {
    background: tokens.colorStatusSuccessBackground1,
    boxShadow: edge(tokens.colorStatusSuccessBorderActive)
  },
  lost: {
    border: `2px dashed ${tokens.colorStatusWarningBorderActive}`,
    background: tokens.colorStatusWarningBackground1,
    boxShadow: `0 0 0 2px #fff, ${tokens.shadow8}`
  },
  open: {
    background: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    boxShadow: `0 0 0 2px #fff, ${tokens.shadow16}`
  },
  count: { padding: "0 6px 0 1px", fontVariantNumeric: "tabular-nums" },
  resolvedSign: { ...sign, background: tokens.colorStatusSuccessBackground3 },
  blockingSign: {
    ...sign,
    background: tokens.colorStatusWarningBackground3,
    "& svg": { width: "10px", height: "10px" }
  },
  unreadSign: {
    ...sign,
    right: "-2px",
    top: "-2px",
    width: "10px",
    height: "10px",
    background: tokens.colorBrandBackground
  }
})
