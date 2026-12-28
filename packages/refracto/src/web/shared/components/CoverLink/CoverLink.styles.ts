import { createCustomFocusIndicatorStyle, makeStyles, tokens } from "@fluentui/react-components"

const COVER = { content: '""', position: "absolute", inset: "0" } as const

export const useCoverLinkStyles = makeStyles({
  /** For the card around such a link. It shows that a click works, as Fluent's own cards do. */
  card: {
    ":hover": { background: tokens.colorNeutralBackground1Hover, boxShadow: tokens.shadow8 },
    ":active": { background: tokens.colorNeutralBackground1Pressed }
  },
  /** For a button that leads to the page of the card around it. */
  button: { "::after": COVER },
  link: {
    display: "block",
    minWidth: "0",
    maxWidth: "100%",
    color: "inherit",
    ":hover": { color: "inherit", textDecorationLine: "none" },
    ":active": { color: "inherit", textDecorationLine: "none" },
    ":hover:active": { color: "inherit", textDecorationLine: "none" },
    "::after": { ...COVER, borderRadius: tokens.borderRadiusMedium },
    ...createCustomFocusIndicatorStyle({
      textDecorationLine: "none",
      "::after": { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: "-2px" }
    })
  }
})
