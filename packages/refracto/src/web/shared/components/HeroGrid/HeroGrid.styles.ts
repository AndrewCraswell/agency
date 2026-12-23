import { makeStyles } from "@fluentui/react-components"

export const useHeroGridStyles = makeStyles({
  grid: {
    display: "grid",
    gap: "16px",
    gridTemplateColumns: "minmax(0, 1.75fr) minmax(360px, 1fr)",
    "@media (max-width: 1240px)": { gridTemplateColumns: "minmax(0, 1fr)" }
  },
  aside: {
    display: "grid",
    gap: "16px",
    alignContent: "start",
    "@media (max-width: 1240px)": { gridTemplateColumns: "1fr 1fr" },
    "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" }
  }
})
