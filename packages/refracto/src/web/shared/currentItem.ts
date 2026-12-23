import { tokens, type GriffelStyle } from "@fluentui/react-components"

/** Marks the item of a list that is open beside it. The item needs `position: relative`. */
export const currentItem = {
  background: tokens.colorBrandBackground2,
  ":hover": { background: tokens.colorBrandBackground2 },
  "::before": {
    content: '""',
    position: "absolute",
    left: "0",
    top: "14px",
    bottom: "14px",
    width: "3px",
    borderRadius: "2px",
    background: tokens.colorCompoundBrandStroke
  }
} satisfies GriffelStyle
