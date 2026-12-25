import { makeStyles, tokens } from "@fluentui/react-components"

const line = `1px solid ${tokens.colorNeutralStroke3}`

export const useRunSkeletonStyles = makeStyles({
  // As high as the lines that they stand for, so that nothing moves when those arrive.
  name: { display: "flex", alignItems: "center", height: "32px" },
  nameLine: { width: "240px" },
  facts: { display: "flex", alignItems: "center", height: "20px", marginTop: "2px" },
  factsLine: { width: "180px" },
  compare: { display: "flex", flex: "1", minHeight: "0", position: "relative" },
  list: { width: "268px", flex: "none", borderRight: line, "@media (max-width: 760px)": { display: "none" } },
  center: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    flex: "1",
    minWidth: "0",
    padding: "14px 20px 20px"
  },
  title: { display: "flex", alignItems: "center", minHeight: "38px" },
  titleLine: { width: "160px" },
  action: { whiteSpace: "nowrap" },
  approve: { minWidth: "120px" },
  details: { width: "336px", flex: "none", borderLeft: line, "@media (max-width: 1220px)": { display: "none" } }
})
