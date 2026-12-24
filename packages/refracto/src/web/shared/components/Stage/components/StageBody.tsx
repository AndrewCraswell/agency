import { mergeClasses } from "@fluentui/react-components"
import { ImageOff48Regular } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import type { Box, Picture } from "../../../../../review/model.ts"
import { Placeholder } from "../../Placeholder/Placeholder.tsx"
import { Rings } from "../../Rings/Rings.tsx"
import type { StageMode, StagePlace, StageProps, StageTool } from "../Stage.types.ts"
import type { StageLayout } from "../Stage.utils.ts"
import type { Lens } from "../useLens.ts"
import type { Zoom } from "../useZoom.ts"
import { ChangedAreas } from "./ChangedAreas.tsx"
import { CommentPins } from "./CommentPins.tsx"
import { Difference } from "./Difference.tsx"
import { IssueMarks } from "./IssueMarks.tsx"
import { PictureTag } from "./PictureTag.tsx"
import { SplitHandle } from "./SplitHandle.tsx"
import { useStageBodyStyles } from "./StageBody.styles.ts"
import { StageImage } from "./StageImage.tsx"
import { StagePane } from "./StagePane.tsx"

export interface StageBodyProps extends StageProps {
  labels: readonly [before: string, after: string]
  /** The part of the pictures that the sheet shows. Everything else here is placed on that part. */
  frame: Box
  mode: StageMode
  layout: StageLayout
  zoom: Zoom
  tool: StageTool | null
  lens: Lens
  /** How much of the slider shows the picture before, as a percentage. */
  split: number
  mix: number
  sensitivity: number
  /** Show the picture before where the one after goes. */
  showsBefore: boolean
  stageHeight: number
  isAnimated: boolean
  failedUrl: string | null
  retry: ReactNode
  onSplit: (split: number) => void
  /** Where someone is writing a new comment. */
  draftPlace: StagePlace | null
  onPlace: (place: StagePlace) => void
  onDraftEnd: () => void
}

type PaneKind = "after" | "before" | "both"

/** The pictures themselves, arranged for one way to compare them. */
export function StageBody(props: StageBodyProps) {
  const { pictures, label, labels, frame, mode, layout, zoom, tool, lens, split, mix, sensitivity, showsBefore } = props
  const { marks = [], comments, proof, onIgnoreArea, outlinesChanges, singleLabel } = props
  const classes = useStageBodyStyles()
  const { after, before, isBeforeMissing, areas } = pictures
  const [beforeLabel, afterLabel] = labels
  const main = after ?? before
  const { scale } = zoom
  const { sheet, isStacked, pane } = layout

  if (!main) {
    return null
  }

  const image = (at: number, picture: Picture, name: string, opacity?: number) => (
    <StageImage
      picture={picture}
      frame={frame}
      scale={at}
      alt={`${label}, ${name.toLowerCase()}`}
      opacity={opacity}
      onError={() => props.onPictureError?.(picture.url)}
    />
  )
  const canIgnore = onIgnoreArea && !tool ? onIgnoreArea : undefined
  const showsAreas =
    outlinesChanges &&
    mode !== "one" &&
    mode !== "difference" &&
    mode !== "overlay" &&
    !showsBefore &&
    !(proof && mode === "side")

  const renderMarks = (kind: PaneKind, at: number, onIgnore?: typeof onIgnoreArea) => (
    <>
      {kind !== "before" && showsAreas && (
        <ChangedAreas
          areas={areas}
          sheet={sheet}
          scale={at}
          startsAt={mode === "slider" ? split : 0}
          isFixed={Boolean(proof)}
          onIgnore={onIgnore}
        />
      )}
      {proof && outlinesChanges && (mode === "side" || mode === "one") && (
        <Rings {...proof.evidence[kind === "before" || showsBefore || mode === "one" ? 0 : 1]} scale={at} />
      )}
      {kind !== "before" && <IssueMarks marks={marks} scale={at} />}
    </>
  )
  const renderPane = (kind: PaneKind, picture: (at: number) => ReactNode, tags: ReactNode, extra?: ReactNode) => (
    <StagePane
      key={kind}
      layout={layout}
      zoom={zoom}
      height={isStacked && kind === "after" ? props.stageHeight - pane.height : pane.height}
      background={main.background}
      tool={tool}
      lens={lens}
      isAnimated={props.isAnimated}
      tags={tags}
      picture={picture(scale)}
      magnified={
        <>
          {picture(lens.scale)}
          {renderMarks(kind, lens.scale)}
        </>
      }
    >
      {renderMarks(kind, scale, canIgnore)}
      {kind !== "before" && comments && (
        <CommentPins
          key={main.url}
          comments={comments}
          sheet={sheet}
          scale={scale}
          sheetEnd={layout.center.x + (sheet.width * scale) / 2 + zoom.x}
          paneWidth={pane.width}
          isPlacing={tool === "comment"}
          draftPlace={props.draftPlace}
          onPlace={props.onPlace}
          onDraftEnd={props.onDraftEnd}
        />
      )}
      {extra}
    </StagePane>
  )
  const renderBroken = (height: number) => (
    <div key="broken" className={classes.broken} style={{ width: pane.width, height }}>
      <Placeholder
        isSmall
        icon={<ImageOff48Regular fontSize={28} />}
        title="This screenshot didn’t load"
        actions={props.retry}
      >
        You can approve once both pictures load.
      </Placeholder>
    </div>
  )
  const isBroken = (picture: Picture | null) => picture !== null && picture.url === props.failedUrl

  if (mode === "one" || !after || !before) {
    const afterTag = singleLabel ?? (isBeforeMissing ? afterLabel : "New")

    return isBroken(main)
      ? renderBroken(pane.height)
      : renderPane(
          "after",
          (at) => image(at, main, afterLabel),
          <PictureTag>{after ? afterTag : beforeLabel}</PictureTag>
        )
  }

  if (mode === "side") {
    return (
      <>
        {isBroken(before)
          ? renderBroken(pane.height)
          : renderPane("before", (at) => image(at, before, beforeLabel), <PictureTag>{beforeLabel}</PictureTag>)}
        {(!isStacked || !zoom.isFit) && (
          <span
            className={mergeClasses(classes.line, isStacked ? classes.lineAcross : classes.lineDown)}
            style={isStacked ? { top: pane.height } : { left: pane.width }}
          />
        )}
        {isBroken(after)
          ? renderBroken(pane.height)
          : renderPane(
              "after",
              (at) => (showsBefore ? image(at, before, beforeLabel) : image(at, after, afterLabel)),
              <PictureTag>{showsBefore ? beforeLabel : afterLabel}</PictureTag>
            )}
      </>
    )
  }

  if (isBroken(before) || isBroken(after)) {
    return renderBroken(pane.height)
  }

  switch (mode) {
    case "slider":
      return renderPane(
        "both",
        (at) => (
          <>
            {image(at, after, afterLabel)}
            <span className={classes.uncovered} style={{ width: `${split}%`, background: before.background }}>
              {image(at, before, beforeLabel)}
            </span>
          </>
        ),
        <>
          <PictureTag>{beforeLabel}</PictureTag>
          <PictureTag>{afterLabel}</PictureTag>
        </>,
        <SplitHandle split={split} onSplit={props.onSplit} />
      )
    case "overlay":
      return renderPane(
        "both",
        (at) => (
          <>
            {image(at, before, beforeLabel)}
            {image(at, after, afterLabel, mix / 100)}
          </>
        ),
        null
      )
    case "difference":
      return renderPane(
        "both",
        () => <Difference before={before} after={after} frame={frame} sensitivity={sensitivity} />,
        null
      )
    case "blink":
      return renderPane(
        "both",
        (at) => (showsBefore ? image(at, before, beforeLabel) : image(at, after, afterLabel)),
        null
      )
  }
}
