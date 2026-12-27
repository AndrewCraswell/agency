import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../shared/media.ts"
import { CANVAS } from "../../shared/surfaces.ts"

export const useAppFrameStyles = makeStyles({
  frame: { display: "flex", flexDirection: "column", flex: "1", minHeight: "0", background: CANVAS },
  body: { display: "flex", flex: "1", minHeight: "0", [PHONE]: { flexDirection: "column-reverse" } },
  sheet: {
    // Nothing on the page can lie over the search, whatever its own order is.
    isolation: "isolate",
    flex: "1",
    minWidth: "0",
    minHeight: "0",
    display: "flex",
    flexDirection: "column",
    background: tokens.colorNeutralBackground1,
    borderRadius: `${tokens.borderRadius3XLarge} ${tokens.borderRadius3XLarge} 0 0`,
    marginRight: "12px",
    boxShadow: tokens.shadow8,
    overflow: "hidden",
    position: "relative",
    [PHONE]: { marginRight: "0" }
  }
})
