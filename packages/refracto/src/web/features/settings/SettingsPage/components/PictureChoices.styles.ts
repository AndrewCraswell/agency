import { makeStyles, tokens } from "@fluentui/react-components"

const ring = `0 0 0 2px ${tokens.colorBrandStroke1}, ${tokens.shadow8}`

export const usePictureChoicesStyles = makeStyles({
  choices: { display: "grid", gap: "14px" },
  choice: {
    padding: "0",
    gap: "0",
    borderRadius: tokens.borderRadiusXLarge,
    boxShadow: `0 0 0 1px ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    transitionProperty: "box-shadow",
    transitionDuration: tokens.durationFaster,
    "::after": { display: "none" },
    ":hover": {
      boxShadow: `0 0 0 1px ${tokens.colorNeutralStroke1}, ${tokens.shadow8}`,
      backgroundColor: tokens.colorNeutralBackground1
    }
  },
  chosen: { boxShadow: ring, ":hover": { boxShadow: ring } },
  picture: {
    position: "relative",
    borderRadius: `${tokens.borderRadiusXLarge} ${tokens.borderRadiusXLarge} 0 0`,
    overflow: "hidden"
  },
  check: {
    position: "absolute",
    right: "7px",
    top: "7px",
    borderRadius: "50%",
    color: tokens.colorCompoundBrandForeground1,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: `0 0 0 1px ${tokens.colorNeutralBackground1}`
  },
  words: {
    display: "flex",
    alignItems: "center",
    boxSizing: "border-box",
    minHeight: "44px",
    padding: "8px 12px",
    overflowWrap: "anywhere"
  },
  chosenLabel: { fontWeight: tokens.fontWeightSemibold }
})
