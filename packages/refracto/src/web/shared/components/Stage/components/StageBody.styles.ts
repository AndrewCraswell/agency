import { makeStyles, tokens } from "@fluentui/react-components"

export const useStageBodyStyles = makeStyles({
  broken: { display: "flex", flex: "none" },
  onTop: { position: "absolute", inset: "0" },
  uncovered: { position: "absolute", left: "0", top: "0", bottom: "0", overflow: "hidden" },
  line: { position: "absolute" },
  lineDown: { top: "0", bottom: "0", width: "1px", background: tokens.colorNeutralStroke2 },
  lineAcross: { left: "0", right: "0", height: "1px", background: tokens.colorNeutralStroke1, zIndex: 1 }
})
