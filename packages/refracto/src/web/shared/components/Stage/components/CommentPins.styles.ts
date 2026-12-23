import { makeStyles, tokens } from "@fluentui/react-components"

export const useCommentPinsStyles = makeStyles({
  surface: { position: "absolute", inset: "0", zIndex: 2 },
  pin: { position: "absolute", minWidth: "32px", padding: "0", zIndex: 3, overflow: "visible" },
  avatar: { borderRadius: "50%", boxShadow: `0 0 0 2px #fff, ${tokens.shadow8}` },
  comment: { display: "grid", gap: "6px", width: "260px" },
  heading: { display: "flex", alignItems: "center", gap: "8px" },
  resolve: { justifySelf: "start", marginTop: "6px" },
  spot: {
    position: "absolute",
    width: "14px",
    height: "14px",
    borderRadius: "50%",
    background: tokens.colorBrandBackground,
    boxShadow: "0 0 0 2px #fff"
  },
  hidden: { visibility: "hidden" },
  form: { display: "grid", gap: "12px", width: "300px" },
  actions: { display: "flex", justifyContent: "flex-end", gap: "8px" }
})
