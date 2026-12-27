import { makeStyles, tokens } from "@fluentui/react-components"

export const useSignInPageStyles = makeStyles({
  buttons: { display: "grid", gap: "12px" },
  // GitHub's own colors: black on a light page, and white on a dark one.
  github: {
    color: tokens.colorNeutralBackground1,
    backgroundColor: tokens.colorNeutralForeground1,
    ":hover": { color: tokens.colorNeutralBackground1, backgroundColor: tokens.colorNeutralForeground2 },
    ":hover:active": { color: tokens.colorNeutralBackground1, backgroundColor: tokens.colorNeutralForeground3 }
  },
  link: { fontSize: "inherit" }
})
