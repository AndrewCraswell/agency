import { makeStyles, tokens } from "@fluentui/react-components"

export const useSetupSkeletonStyles = makeStyles({
  // As high as the lines that they stand for, so that nothing moves when the project is there.
  title: { display: "grid", alignContent: "center", height: tokens.lineHeightBase500 },
  facts: { display: "grid", alignContent: "center", height: tokens.lineHeightBase300 },
  file: {
    display: "grid",
    gap: "14px",
    padding: "20px 24px",
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow4
  }
})
