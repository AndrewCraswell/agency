import { makeStyles, tokens } from "@fluentui/react-components"

export const useReviewerRowStyles = makeStyles({
  row: { display: "flex", alignItems: "center", gap: "12px", minHeight: "40px" },
  quiet: {
    "& .reviewer-menu": { opacity: 0, transitionProperty: "opacity", transitionDuration: tokens.durationFast },
    ":hover .reviewer-menu": { opacity: 1 },
    ":focus-within .reviewer-menu": { opacity: 1 },
    "& .reviewer-menu[aria-expanded=true]": { opacity: 1 },
    "@media (hover: none)": { "& .reviewer-menu": { opacity: 1 } }
  },
  words: { display: "grid", flex: "1", minWidth: "0", overflowWrap: "anywhere" }
})
