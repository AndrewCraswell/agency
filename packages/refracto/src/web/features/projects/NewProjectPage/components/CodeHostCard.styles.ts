import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeHostCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  scene: {
    display: "flex",
    alignItems: "center",
    height: "200px",
    padding: "0 0 0 40px",
    position: "relative",
    overflow: "hidden",
    color: "#fff"
  },
  // The same in both themes, like a photo.
  repositories: {
    position: "absolute",
    left: "46%",
    top: "24px",
    width: "300px",
    background: "#fff",
    color: "#242424",
    borderRadius: tokens.borderRadiusXLarge,
    boxShadow: "0 14px 34px rgba(0, 12, 50, .38)",
    transform: "rotate(-4deg)"
  },
  repository: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    height: "50px",
    padding: "0 20px",
    ":not(:last-child)": { borderBottom: "1px solid #e8e8e8" }
  },
  footer: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px" },
  name: { margin: "0" }
})
