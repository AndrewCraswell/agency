import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { fade } from "../../../../shared/surfaces.ts"

export const useNotificationsPopoverStyles = makeStyles({
  place: { position: "relative", display: "flex" },
  openBell: { color: tokens.colorBrandForeground1, background: fade(tokens.colorNeutralBackground1, 55) },
  count: { position: "absolute", left: "16px", top: "-2px", pointerEvents: "none" },
  surface: {
    display: "flex",
    flexDirection: "column",
    boxSizing: "border-box",
    width: "420px",
    maxHeight: "min(644px, calc(100dvh - 72px))",
    padding: "0",
    overflow: "hidden",
    // It covers the page, and leaves the bar on top and the places below.
    [PHONE]: { width: "100vw", height: "calc(100dvh - 116px)", maxHeight: "none", borderRadius: "0" }
  }
})
