import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"
import { tintOf } from "../../surfaces.ts"

export const useConnectionPictureStyles = makeStyles({
  picture: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    height: "176px",
    borderRadius: tokens.borderRadiusXLarge,
    [PHONE]: { height: "144px" }
  },
  ready: { background: tintOf("actions"), color: tokens.colorBrandForeground1 },
  connected: { background: tintOf("data display"), color: tokens.colorStatusSuccessForeground1 },
  place: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "72px",
    height: "72px",
    borderRadius: tokens.borderRadiusXLarge,
    background: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow8
  },
  /** GitHub's own black, in either theme. */
  github: { background: "#24292f", color: "#fff" },
  line: { width: "52px", borderTop: "2px dashed currentColor", [PHONE]: { width: "28px" } },
  link: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "36px",
    height: "36px",
    borderRadius: tokens.borderRadiusCircular,
    background: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow4
  },
  check: { background: tokens.colorStatusSuccessBackground3, color: tokens.colorNeutralForegroundOnBrand }
})
