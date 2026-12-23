import { makeStyles } from "@fluentui/react-components"

export const useTopBarStyles = makeStyles({
  bar: {
    display: "grid",
    gridTemplateColumns: "minmax(180px, 1fr) minmax(200px, 480px) minmax(180px, 1fr)",
    alignItems: "center",
    gap: "16px",
    height: "56px",
    padding: "0 20px 0 28px",
    flex: "none",
    "@media (max-width: 720px)": { gridTemplateColumns: "auto minmax(0, 1fr) auto", padding: "0 12px" }
  },
  home: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    color: "inherit",
    textDecorationLine: "none",
    justifySelf: "start"
  },
  name: { "@media (max-width: 720px)": { display: "none" } },
  end: { display: "flex", alignItems: "center", gap: "4px", justifySelf: "end" }
})
