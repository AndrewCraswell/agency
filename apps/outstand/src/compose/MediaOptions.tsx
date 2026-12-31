import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Slider } from "@buildkitgg/shadcn/slider"
import { Contrast, Crop, FlipHorizontal2, RotateCcw, RotateCw, Sun, Sunset } from "lucide-react"
import { useEffect, useRef } from "react"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import { clipStyle, colorFilters, drawOverlay, type MediaEdits } from "./clipExport"

const quickEdits = [
  {
    Icon: Crop,
    title: "Square crop",
    detail: "Frame the center for a square post.",
    patch: { ratio: "1:1 Square", zoom: 100, positionX: 50, positionY: 50 }
  },
  {
    Icon: Sun,
    title: "Brighten",
    detail: "Lift shadows with a brighter exposure.",
    patch: { brightness: 115, contrast: 95 }
  },
  {
    Icon: Sunset,
    title: "Warm tones",
    detail: "Give the colors a softer, warmer look.",
    patch: { filter: "Warm", saturation: 90 }
  },
  {
    Icon: Contrast,
    title: "Black and white",
    detail: "Remove color and increase contrast.",
    patch: { filter: "Mono", contrast: 110 }
  }
]

export function MediaOverlay({ settings }: { settings: MediaEdits }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { width, height } = clipStyle(settings)
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d")

    if (ctx) {
      ctx.clearRect(0, 0, width, height)
      drawOverlay(ctx, settings)
    }
  }, [settings, width, height])

  return settings.overlay ? (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      className="absolute inset-0 size-full pointer-events-none"
      aria-label={settings.overlay}
    />
  ) : null
}

type MediaOptionsProps = {
  media: "Video" | "Photo"
  tool: string
  settings: MediaEdits
  onChange: (patch: Partial<MediaEdits>, replace?: boolean) => void
}

const adjustments = [
  ["Crop", "zoom", "Zoom", 100, 220, 100],
  ["Crop", "positionX", "Horizontal position", 0, 100, 50],
  ["Crop", "positionY", "Vertical position", 0, 100, 50],
  ["Adjust", "brightness", "Brightness", 20, 220, 100],
  ["Adjust", "contrast", "Contrast", 0, 200, 100],
  ["Adjust", "saturation", "Saturation", 0, 200, 100],
  ["Text", "overlaySize", "Text size", 50, 150, 100],
  ["Text", "overlayY", "Text position", 20, 95, 85]
] as const

function Adjustments({ media, tool, settings, onChange }: MediaOptionsProps) {
  const adjusting = useRef("")
  const group = ["Stickers", "Brand"].includes(tool) ? "Text" : tool

  if (group === "Text" && !settings.overlay) {
    return null
  }

  return adjustments.map(([section, field, title, min, max, fallback]) => {
    if (section !== group || (media === "Video" && field !== "brightness" && field !== "zoom")) {
      return null
    }

    const value = settings[field] ?? fallback

    return (
      <Label key={field} className="grid gap-4">
        <span className="flex justify-between gap-3">
          {title}
          <span className="text-muted-foreground tabular-nums">{value}%</span>
        </span>
        <Slider
          aria-label={title}
          value={[value]}
          min={min}
          max={max}
          onValueChange={(v) => {
            onChange({ [field]: Array.isArray(v) ? v[0] : v }, adjusting.current === field)
            adjusting.current = field
          }}
          onValueCommitted={() => {
            adjusting.current = ""
          }}
        />
      </Label>
    )
  })
}

export function MediaOptions({ media, tool, settings, onChange: change }: MediaOptionsProps) {
  const { data, draft: p } = useOrganization()
  const { width, height } = clipStyle(settings)
  const widths = media === "Photo" ? [1440, 1080, 720] : [1080, 720]
  const sizes = widths.map((w) => w + " × " + clipStyle({ ...settings, width: w }).height + " px")
  const rotation = settings.rotation ?? 0
  const colors = data.workspaces.find((c) => c.id === p.workspaceId)?.colors ?? []

  return (
    <>
      <div>
        <h2 className="text-[22px] font-semibold leading-8">{tool}</h2>
        {tool === "Quick edits" && (
          <>
            <small className="block mt-2">Preview an edit. Use Undo to go back.</small>
            <div className="mt-3">
              {quickEdits.map(({ Icon, title, detail, patch }) => (
                <Button
                  key={title}
                  variant="ghost"
                  className="w-full h-auto justify-start gap-3.5 rounded-none border-b min-h-[100px] px-1 text-left whitespace-normal"
                  aria-label={title}
                  onClick={() => change(patch)}
                >
                  <span className="bg-secondary text-secondary-foreground p-3 rounded-lg">
                    <Icon size={15} />
                  </span>
                  <span className="grid gap-1">
                    <strong>{title}</strong>
                    <small className="text-muted-foreground font-normal">{detail}</small>
                  </span>
                </Button>
              ))}
            </div>
          </>
        )}
      </div>

      {tool === "Crop" && media === "Photo" && (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Rotate left"
            onClick={() => change({ rotation: (rotation + 270) % 360 })}
          >
            <RotateCcw />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Rotate right"
            onClick={() => change({ rotation: (rotation + 90) % 360 })}
          >
            <RotateCw />
          </Button>
          <Button
            variant="outline"
            aria-pressed={!!settings.mirror}
            onClick={() => change({ mirror: !settings.mirror })}
          >
            <FlipHorizontal2 />
            Flip
          </Button>
          <output className="text-sm tabular-nums">{rotation}°</output>
        </div>
      )}
      {tool === "Filters" && (
        <Choice
          label="Color filter"
          options={media === "Photo" ? colorFilters : ["Original", "Mono", "Warm"]}
          value={settings.filter}
          onChange={(filter) => change({ filter })}
        />
      )}
      {["Text", "Stickers", "Brand"].includes(tool) && (
        <Label className="grid gap-3">
          Overlay text
          <Input value={settings.overlay} maxLength={48} onChange={(e) => change({ overlay: e.target.value })} />
        </Label>
      )}
      {tool === "Stickers" && (
        <div className="flex flex-wrap gap-2">
          {["☕", "✦", "♡", "☀", "🎉"].map((sticker) => (
            <Button
              key={sticker}
              disabled={settings.overlay.length + sticker.length > 48}
              variant="outline"
              onClick={() => change({ overlay: settings.overlay + sticker })}
            >
              {sticker}
            </Button>
          ))}
        </div>
      )}
      {tool === "Brand" && (
        <>
          <Label>
            Text color
            <Input type="color" value={settings.color} onChange={(e) => change({ color: e.target.value })} />
          </Label>
          <div className="flex gap-2 flex-wrap">
            {colors.map((color) => (
              <Button
                size="icon"
                aria-label={"Use " + color}
                key={color}
                style={{ background: color }}
                onClick={() => change({ color })}
              />
            ))}
          </div>
        </>
      )}
      <Adjustments media={media} tool={tool} settings={settings} onChange={change} />
      <Label className="grid gap-2 lg:mt-[52px] [&>div]:w-full [&_select]:w-full [&_select]:h-10">
        Output size
        <Choice
          label="Output size"
          options={sizes}
          value={width + " × " + height + " px"}
          onChange={(value) => change({ width: parseInt(value, 10) })}
        />
      </Label>
    </>
  )
}
