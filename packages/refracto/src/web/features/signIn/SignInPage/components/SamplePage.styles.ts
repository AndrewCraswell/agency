import { makeStyles } from "@fluentui/react-components"

export const useSamplePageStyles = makeStyles({
  page: { width: "772px", minHeight: "900px", background: "#f5f5f5" },
  top: { display: "grid", gap: "24px", padding: "24px 40px 28px", color: "#fff", background: "#0b3a5e" },
  menu: { display: "flex", alignItems: "center", gap: "28px" },
  grow: { flex: "1" },
  words: { display: "grid", gap: "4px" },
  days: { display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "8px" },
  day: {
    display: "grid",
    padding: "8px 12px",
    borderRadius: "4px",
    background: "rgba(255, 255, 255, .12)"
  },
  chosenDay: { color: "#242424", background: "#fff" },
  flights: { display: "grid", gap: "12px", padding: "24px 40px" },
  flight: { flexDirection: "row", alignItems: "center", gap: "24px", padding: "16px 20px" },
  stop: { display: "grid" },
  trip: { display: "grid", flex: "1", textAlign: "center" },
  line: { flex: "none", margin: "2px 0" },
  price: { width: "56px", textAlign: "right" }
})
