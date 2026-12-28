import { makeStyles, tokens } from "@fluentui/react-components"

export const useFirstRunPicturesStyles = makeStyles({
  place: { borderRadius: tokens.borderRadiusXLarge, padding: "0 12px" },
  empty: { opacity: "0.5" },
  ring: {
    width: "16px",
    height: "16px",
    borderRadius: tokens.borderRadiusCircular,
    border: `2px solid ${tokens.colorBrandStroke2Contrast}`
  }
})
