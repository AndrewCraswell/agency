import { Button, Spinner } from "@fluentui/react-components"
import { ImageOff48Regular } from "@fluentui/react-icons"
import { useMediaQuery, useReducedMotion, useWindowEvent } from "@mantine/hooks"
import { useState } from "react"
import { findFrame } from "../../frame.ts"
import { useKeys } from "../../hooks/useKeys.ts"
import { useSize } from "../../hooks/useSize.ts"
import { COVERING_QUERY, TIGHT_WIDTH } from "../../media.ts"
import { BarDivider } from "../FloatingBar/BarDivider.tsx"
import { FloatingBar } from "../FloatingBar/FloatingBar.tsx"
import { Placeholder } from "../Placeholder/Placeholder.tsx"
import { StageBody } from "./components/StageBody.tsx"
import { StageNote } from "./components/StageNote.tsx"
import { StageTools } from "./components/StageTools.tsx"
import { ViewControls } from "./components/ViewControls.tsx"
import { moveOntoFrame } from "./moveOntoFrame.ts"
import { useStageStyles } from "./Stage.styles.ts"
import type { StageMode, StagePlace, StageProps, StageTool } from "./Stage.types.ts"
import { layOut } from "./Stage.utils.ts"
import { useLens } from "./useLens.ts"
import { useZoom, ZOOM_IN, ZOOM_OUT } from "./useZoom.ts"

const CONTROLS = "button, a, [role=tab], [role=radio], [role=slider], [role=listitem]"
const HALF = 50
const MIDDLE = 0.5
const START_SENSITIVITY = 85

/** Two pictures on a light table, with everything it takes to compare them. */
export function Stage(props: StageProps) {
  const { pictures, view, singleLabel, outlinesChanges, onOutlineChanges, comments, proof, isLoading = false } = props
  const classes = useStageStyles()
  const reducesMotion = useReducedMotion(false, { getInitialValueInEffect: false })
  const isNarrow = useMediaQuery(COVERING_QUERY, false, { getInitialValueInEffect: false })
  const [ref, stageSize] = useSize<HTMLElement>()
  const [noteRef, noteSize] = useSize<HTMLDivElement>()
  const hasTallBar = isNarrow || stageSize.width <= TIGHT_WIDTH
  const { after, before } = pictures
  const canCompare = Boolean(after && before)
  const canOutline = Boolean(proof) || (canCompare && singleLabel === undefined)
  const mode: StageMode = canCompare && singleLabel === undefined ? view : "one"
  const pictureKey = `${after?.url ?? ""} ${before?.url ?? ""}`
  const frame = findFrame(mode === "one" ? [after ?? before] : [after, before])
  const onFrame = moveOntoFrame(props, frame)
  const [firstArea] = onFrame.pictures.areas
  const note = mode === "one" ? props.note : undefined
  const noteHeight = note ? noteSize.height : 0
  const sheet = { width: frame[2], height: frame[3] }
  const layout = layOut(stageSize, sheet, mode, hasTallBar, firstArea, noteHeight)
  const zoom = useZoom(layout, pictureKey)
  const lens = useLens(zoom.scale)
  const [split, setSplit] = useState(HALF)
  const [mix, setMix] = useState(HALF)
  const [sensitivity, setSensitivity] = useState(START_SENSITIVITY)
  const [chosenTool, setChosenTool] = useState<StageTool | null>(null)
  const [draftPlace, setDraftPlace] = useState<{ place: StagePlace; pictureKey: string } | null>(null)
  const [isHeld, setIsHeld] = useState(false)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const labels = proof?.labels ?? (["Before", "After"] as const)
  const isReady = !isLoading && stageSize.width > 0
  const isMoving = comments?.isMoving ?? false
  const tool = isMoving ? "comment" : chosenTool

  function setTool(next: StageTool | null) {
    setChosenTool(next)

    if (isMoving) {
      comments?.onMove(null)
    }
  }

  /** Takes a place on the part of the picture that the stage shows. */
  function handlePlace(place: StagePlace) {
    if (isMoving) {
      onFrame.comments?.onMove(place)
    } else {
      setDraftPlace({ place, pictureKey })
      setChosenTool(null)
    }
  }

  function reportError(url: string | null) {
    setFailedUrl(url)
    props.onPictureError?.(url)
  }

  useKeys((key, event) => {
    if (key === " " && mode !== "one" && !(event.target instanceof Element && event.target.closest(CONTROLS))) {
      event.preventDefault()
      setIsHeld(true)
    } else if (key === "o") {
      onOutlineChanges(!outlinesChanges)
    } else if (key === "m") {
      setTool(tool === "magnifier" ? null : "magnifier")
    } else if (key === "c" && comments) {
      setTool(tool === "comment" ? null : "comment")
    } else if (key === "escape" && tool === "comment") {
      setTool(null)
    } else if (key === "enter" && tool === "comment" && event.target === document.body) {
      // The box opens before the key is up, and Enter would press its first button.
      event.preventDefault()
      handlePlace({ x: MIDDLE, y: MIDDLE, area: null, part: null })
    } else if (key === "+" || key === "=") {
      zoom.zoomBy(ZOOM_IN)
    } else if (key === "-") {
      zoom.zoomBy(ZOOM_OUT)
    } else if (key === "0") {
      zoom.reset()
    }
  })
  useWindowEvent("keyup", ({ key }) => {
    if (key === " ") {
      setIsHeld(false)
    }
  })

  return (
    <section
      ref={ref}
      data-part="stage"
      aria-label="Comparison"
      className={classes.stage}
      style={{ flexDirection: layout.isStacked ? "column" : "row" }}
    >
      {isLoading && (
        <div className={classes.loading}>
          <Spinner label="Loading screenshots" labelPosition="below" />
        </div>
      )}
      {isReady && !after && !before && (
        <Placeholder isSmall icon={<ImageOff48Regular fontSize={28} />} title="There’s no picture">
          {pictures.isBeforeMissing
            ? "The approved picture isn’t on this computer."
            : "The story failed before Refracto could take one."}
        </Placeholder>
      )}
      {isReady && (after ?? before) && (
        <StageBody
          {...props}
          {...onFrame}
          frame={frame}
          labels={labels}
          mode={mode}
          layout={layout}
          zoom={zoom}
          tool={tool}
          lens={lens}
          split={split}
          mix={mix}
          sensitivity={sensitivity}
          showsBefore={isHeld}
          stageHeight={stageSize.height}
          isAnimated={!reducesMotion}
          failedUrl={failedUrl}
          retry={<Button onClick={() => reportError(null)}>Try again</Button>}
          onPictureError={reportError}
          onSplit={setSplit}
          draftPlace={draftPlace?.pictureKey === pictureKey ? draftPlace.place : null}
          onPlace={handlePlace}
          onDraftEnd={() => setDraftPlace(null)}
        />
      )}
      {note && (
        <StageNote
          {...layout.note}
          label={note.label}
          contentRef={noteRef}
          isLong={noteHeight > layout.note.mostHeight}
        >
          {note.content}
        </StageNote>
      )}
      {isReady && (
        <ViewControls
          mode={mode}
          labels={labels}
          mix={mix}
          sensitivity={sensitivity}
          onMix={setMix}
          onSensitivity={setSensitivity}
        />
      )}
      <FloatingBar label={props.children ? "Review" : "Look closer"}>
        <StageTools
          zoom={zoom}
          tool={tool}
          isDisabled={isLoading}
          outlinesChanges={outlinesChanges}
          outlineLabel={proof ? "Outline the issue (O)" : "Outline changes (O)"}
          canOutline={canOutline}
          showsOutline={isLoading || canOutline || Boolean(props.children)}
          canComment={isLoading || Boolean(comments)}
          onTool={setTool}
          onOutlineChanges={onOutlineChanges}
        />
        {props.children && (
          <>
            <BarDivider />
            {props.children}
          </>
        )}
      </FloatingBar>
    </section>
  )
}
