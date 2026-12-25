import { makeStyles, tokens } from "@fluentui/react-components"

export const useSkeletonStyles = makeStyles({
  row: {
    display: "flex",
    alignItems: "center",
    gap: "20px",
    height: "68px",
    ":not(:last-child)": { borderBottom: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  rowPicture: { width: "84px", height: "44px" },
  rowTitle: { display: "grid", gap: "8px", flex: "3" },
  rowStatus: { flex: "2" },
  rowEnd: { flex: "1" },
  card: { borderRadius: tokens.borderRadiusXLarge, boxShadow: tokens.shadow4, overflow: "hidden" },
  cardPicture: { height: "168px", borderRadius: "0" },
  cardText: { display: "grid", gap: "10px", padding: "16px" },
  hero: { height: "268px", borderRadius: tokens.borderRadius2XLarge },
  heroSmall: { height: "126px", borderRadius: tokens.borderRadius2XLarge },
  // Keeps its rows together and as wide as the column, also where it stretches.
  list: {
    display: "grid",
    alignContent: "start",
    gap: "20px",
    width: "100%",
    padding: "16px",
    boxSizing: "border-box"
  },
  listItem: { display: "flex", alignItems: "center", gap: "12px" },
  listPicture: { width: "64px", height: "48px" },
  listText: { display: "grid", gap: "8px", flex: "1" },
  panel: { padding: "20px", display: "grid", gap: "28px" },
  panelPictures: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" },
  panelPicture: { height: "62px" },
  panelText: { display: "grid", gap: "10px" }
})
