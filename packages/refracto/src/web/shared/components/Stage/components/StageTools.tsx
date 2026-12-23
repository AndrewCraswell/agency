import {
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  mergeClasses,
  Toolbar,
  ToolbarButton,
  ToolbarToggleButton
} from "@fluentui/react-components"
import {
  Add16Regular,
  BorderOutside20Regular,
  CommentAdd20Regular,
  SearchSquare20Regular,
  Subtract16Regular
} from "@fluentui/react-icons"
import { Hint } from "../../Hint/Hint.tsx"
import type { StageTool } from "../Stage.types.ts"
import { ZOOM_IN, ZOOM_OUT, type Zoom } from "../useZoom.ts"
import { useStageToolsStyles } from "./StageTools.styles.ts"

export interface StageToolsProps {
  zoom: Zoom
  tool: StageTool | null
  /** The pictures are still loading. */
  isDisabled: boolean
  outlinesChanges: boolean
  outlineLabel: string
  canOutline: boolean
  canComment: boolean
  onTool: (tool: StageTool | null) => void
  onOutlineChanges: (isOn: boolean) => void
}

const OUTLINE = "outline"
const TOOLS: readonly StageTool[] = ["magnifier", "comment"]
const SCALES = [1, 2, 4]

export function StageTools(props: StageToolsProps) {
  const { zoom, tool, isDisabled, outlinesChanges, outlineLabel, canOutline, canComment, onTool, onOutlineChanges } =
    props
  const classes = useStageToolsStyles()
  const percent = isDisabled ? "100%" : `${Math.round(zoom.scale * 100)}%`

  function handleChange(checked: readonly string[]) {
    const tools = TOOLS.filter((candidate) => checked.includes(candidate))
    onOutlineChanges(checked.includes(OUTLINE))
    // Only one tool works at a time, so a new one replaces the one before it.
    onTool(tools.find((candidate) => candidate !== tool) ?? tools[0] ?? null)
  }

  return (
    <Toolbar
      data-part="tools"
      aria-label="Picture tools"
      checkedValues={{ on: [...(outlinesChanges ? [OUTLINE] : []), ...(tool ? [tool] : [])] }}
      className={classes.tools}
      onCheckedValueChange={(_, { checkedItems }) => handleChange(checkedItems)}
    >
      <Hint label="Zoom out (-)">
        <ToolbarButton
          disabled={isDisabled}
          icon={<Subtract16Regular />}
          className={classes.step}
          onClick={() => zoom.zoomBy(ZOOM_OUT)}
        />
      </Hint>
      <Menu positioning="above">
        <MenuTrigger disableButtonEnhancement>
          <ToolbarButton disabled={isDisabled} aria-label={`Zoom, ${percent}`} className={classes.scale}>
            {percent}
          </ToolbarButton>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <MenuItem secondaryContent="0" onClick={zoom.reset}>
              Fit
            </MenuItem>
            {SCALES.map((scale) => (
              <MenuItem key={scale} onClick={() => zoom.zoomTo(scale)}>
                {scale * 100}%
              </MenuItem>
            ))}
          </MenuList>
        </MenuPopover>
      </Menu>
      <Hint label="Zoom in (+)">
        <ToolbarButton
          disabled={isDisabled}
          icon={<Add16Regular />}
          className={mergeClasses(classes.step, classes.lastStep)}
          onClick={() => zoom.zoomBy(ZOOM_IN)}
        />
      </Hint>
      <Hint label="Magnifier (M)">
        <ToolbarToggleButton
          disabled={isDisabled}
          name="on"
          value="magnifier"
          appearance="subtle"
          icon={<SearchSquare20Regular />}
        />
      </Hint>
      {canOutline && (
        <Hint label={outlineLabel}>
          <ToolbarToggleButton
            disabled={isDisabled}
            name="on"
            value={OUTLINE}
            appearance="subtle"
            icon={<BorderOutside20Regular />}
          />
        </Hint>
      )}
      {canComment && (
        <Hint label="Comment on the picture (C)">
          <ToolbarToggleButton
            disabled={isDisabled}
            name="on"
            value="comment"
            appearance="subtle"
            icon={<CommentAdd20Regular />}
          />
        </Hint>
      )}
    </Toolbar>
  )
}
