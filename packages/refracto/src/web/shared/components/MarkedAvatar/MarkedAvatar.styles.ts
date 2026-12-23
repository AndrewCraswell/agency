import { makeStyles, tokens } from "@fluentui/react-components"

const corner = { position: "absolute", right: "-5px", bottom: "-4px", display: "grid", placeItems: "center" } as const

export const useMarkedAvatarStyles = makeStyles({
  root: { position: "relative", display: "inline-flex", flex: "none" },
  answer: { ...corner, padding: "1.5px", borderRadius: "50%", background: tokens.colorNeutralBackground1 },
  notice: {
    ...corner,
    width: "16px",
    height: "16px",
    borderRadius: "50%",
    background: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    boxShadow: `0 0 0 2px ${tokens.colorNeutralBackground1}`,
    "& svg": { width: "11px", height: "11px" }
  }
})
