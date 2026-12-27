import { makeStyles, tokens } from "@fluentui/react-components"

export const useSetupSkeletonStyles = makeStyles({
  file: {
    display: "grid",
    gap: "14px",
    padding: "20px 24px",
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow4
  }
})
