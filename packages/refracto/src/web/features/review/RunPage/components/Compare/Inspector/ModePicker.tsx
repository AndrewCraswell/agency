import { Body1Strong, Button, Caption1, Caption1Strong, mergeClasses } from "@fluentui/react-components"
import { ChevronDown20Regular } from "@fluentui/react-icons"
import { uniq } from "es-toolkit"
import { useState } from "react"
import type { Shot, Verdict } from "../../../../../../../review/model.ts"
import { PictureSheet, sheetOf } from "../../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { StatusIcon } from "../../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { capitalize, formatMode, formatScreen } from "../../../../../../shared/format.ts"
import { describeShot } from "../../../../../../shared/modes.ts"
import { PLAIN_TINT, tintOf } from "../../../../../../shared/surfaces.ts"
import { useModePickerStyles } from "./ModePicker.styles.ts"

export interface ModePickerProps {
  shots: readonly Shot[]
  kind: string
  current: Shot
  verdictOf: (shot: Shot) => Verdict | null
  onShot: (shot: Shot) => void
}

const MOST_SHOTS = 6

/**
 * The modes this story is captured in, each with its name and exact screen size, what happened there, and what was decided
 * about it. For a wider change, a few examples.
 */
export function ModePicker({ shots, kind, current, verdictOf, onShot }: ModePickerProps) {
  const classes = useModePickerStyles()
  const [showsAll, setShowsAll] = useState(false)
  const isExamples = Boolean(shots[0]?.example)
  const isCut = shots.length > MOST_SHOTS && !showsAll && !isExamples
  const title = isExamples ? "Examples" : "Modes"
  const [first] = shots

  return (
    <section aria-label={title} className={classes.root}>
      <div className={classes.heading}>
        <Body1Strong as="h3" className={classes.title}>
          {title}
        </Body1Strong>
        {first?.example && <Quiet isSmall>{formatMode(first.modeName, first.modeSize)}</Quiet>}
      </div>
      <div className={classes.grid}>
        {(isCut ? pickShots(shots, current) : shots).map((shot) => {
          const isCurrent = shot.id === current.id
          const sheet = sheetOf(shot)
          const verdict = verdictOf(shot)

          return (
            <Button
              key={shot.id}
              appearance="transparent"
              aria-pressed={isCurrent}
              className={classes.shot}
              onClick={() => onShot(shot)}
            >
              <span
                className={mergeClasses(classes.desk, isCurrent && classes.currentDesk)}
                style={{ background: isExamples ? PLAIN_TINT : tintOf(kind) }}
              >
                {sheet && (
                  <PictureSheet
                    {...sheet}
                    width={78}
                    height={44}
                    className={mergeClasses(classes.sheet, !needsLook(shot) && classes.unchanged)}
                  />
                )}
                {verdict && (
                  <span className={classes.verdict}>
                    <StatusIcon
                      status={verdict === "approved" ? "passed" : "failed"}
                      aria-label={capitalize(verdict)}
                    />
                  </span>
                )}
              </span>
              <span className={classes.words}>
                <Caption1Strong className={mergeClasses(classes.name, isCurrent && classes.currentName)}>
                  {shot.example ?? shot.modeName}
                </Caption1Strong>
                {!isExamples && shot.modeSize && (
                  <Caption1 className={classes.size}>{formatScreen(shot.modeSize)}</Caption1>
                )}
                <Note shot={shot} />
              </span>
            </Button>
          )
        })}
      </div>
      {isCut && (
        <Button
          size="small"
          appearance="transparent"
          icon={<ChevronDown20Regular />}
          iconPosition="after"
          className={classes.more}
          onClick={() => setShowsAll(true)}
        >
          Show every mode
        </Button>
      )}
    </section>
  )
}

/** What happened in this mode. Those with something to look at stand out from those without. */
function Note({ shot }: { shot: Shot }) {
  const classes = useModePickerStyles()
  const words = describeShot(shot)

  return needsLook(shot) ? (
    <Caption1Strong className={words === "New" ? classes.new : classes.changed}>{words}</Caption1Strong>
  ) : (
    <Caption1 className={classes.note}>{words}</Caption1>
  )
}

function needsLook({ isChanged, toDecide }: Shot): boolean {
  return isChanged || toDecide !== null
}

/** Keeps a few in their usual order: the one that is open, those that need a look, and then the others. */
function pickShots(shots: readonly Shot[], current: Shot): readonly Shot[] {
  const picked = uniq([current, ...shots.filter(needsLook), ...shots]).slice(0, MOST_SHOTS)

  return shots.filter((shot) => picked.includes(shot))
}
