import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useRunTitleStyles = makeStyles({
  root: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    minWidth: "0",
    paddingBlock: "10px",
    [PHONE]: { gap: "12px" }
  },
  icon: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "84px",
    height: "44px",
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground3
  },
  words: { display: "grid", minWidth: "0" },
  title: { textWrap: "pretty", overflowWrap: "anywhere" },
  source: {
    display: "flex",
    gap: "12px",
    lineHeight: tokens.lineHeightBase200,
    minWidth: "0",
    color: tokens.colorNeutralForeground3,
    // The title matters more when there is little room.
    [PHONE]: { display: "none" }
  },
  // Above the link that covers the row.
  pullRequest: { position: "relative", zIndex: "1", flex: "none" }
})
