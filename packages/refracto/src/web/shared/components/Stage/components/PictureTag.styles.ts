import { makeStyles, tokens } from "@fluentui/react-components"

export const usePictureTagStyles = makeStyles({
  tag: {
    background: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow4,
    color: tokens.colorNeutralForeground3,
    fontWeight: tokens.fontWeightRegular,
    pointerEvents: "none"
  },
  active: { color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightSemibold }
})
