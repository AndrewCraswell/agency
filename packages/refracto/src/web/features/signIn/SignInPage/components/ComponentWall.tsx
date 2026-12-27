import { samples, type SampleName } from "../../../../shared/components/PictureFan/samples.ts"
import { tintOf } from "../../../../shared/surfaces.ts"
import { useComponentWallStyles } from "./ComponentWall.styles.ts"

interface Column {
  /** How far down the column starts, as a part of its width. The columns differ, so no row lines up. */
  start: string
  /** Its first color. The next pictures take the ones after it. */
  tint: number
  names: readonly SampleName[]
}

const TINTS = ["actions", "overlays", "inputs", "data display"].map(tintOf)

const COLUMNS: readonly Column[] = [
  { start: "24%", tint: 0, names: ["list", "menu", "slider", "calendar", "carousel", "dropdown", "persona"] },
  { start: "-4%", tint: 2, names: ["calendar", "checkbox", "card", "dialog", "tabs", "rating", "popover", "buttons"] },
  { start: "28%", tint: 0, names: ["nav", "table", "dropdown", "switch", "darkCard", "toast", "menu", "list"] },
  {
    start: "4%",
    tint: 2,
    names: ["popover", "persona", "calendar", "carousel", "nav", "slider", "card", "table"]
  }
]

/** The components that Refracto looks after. The wall is tilted and cut off, so nobody takes it for a page to use. */
export function ComponentWall() {
  const classes = useComponentWallStyles()

  return (
    <div aria-hidden className={classes.frame}>
      <div className={classes.wall}>
        {COLUMNS.map(({ start, tint, names }) => (
          <div key={names.join()} style={{ marginTop: start }}>
            {names.map((name, index) => (
              <div key={name} className={classes.tile} style={{ background: TINTS[(tint + index) % TINTS.length] }}>
                <img
                  src={samples[name].url}
                  width={samples[name].width}
                  height={samples[name].height}
                  alt=""
                  className={classes.picture}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
