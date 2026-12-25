import { makeStyles, tokens } from "@fluentui/react-components"

export const useItemCheckboxStyles = makeStyles({
  /** Lies in the corner of the picture, and takes no more of it than a finger needs. */
  checkbox: { position: "absolute", zIndex: "1", alignSelf: "start", width: "24px", height: "24px", overflow: "clip" },
  indicator: { margin: "4px", boxShadow: `0 0 0 1.5px ${tokens.colorNeutralBackground1}` },
  /** Without a fill of its own, an empty checkbox would show the picture. */
  emptyIndicator: { background: tokens.colorNeutralBackground1 },
  selected: {
    background: tokens.colorBrandBackground2,
    ":hover": { background: tokens.colorBrandBackground2 }
  }
})
