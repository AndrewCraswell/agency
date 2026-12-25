import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Slider } from "@buildkitgg/shadcn/slider"
import { AudioLines, Captions, Crop, Eraser, Maximize, Scan } from "lucide-react"
import { useEffect, useRef } from "react"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import { clipStyle, drawOverlay, type MediaEdits } from "./clipExport"

const videoTools = [
  { Icon: Captions, title: "Generate captions", detail: "Transcribe the audio in this clip." },
  { Icon: Crop, title: "Smart crop", detail: "Keep the subject in frame." },
  { Icon: AudioLines, title: "Reduce background noise", detail: "Make voices easier to hear." },
  { Icon: Maximize, title: "Upscale", detail: "Sharpen the exported clip." }
]

const photoTools = [
  { Icon: Scan, title: "Remove background", detail: "Keep the subject and remove the background." },
  { Icon: Crop, title: "Smart crop", detail: "Fit the subject to each channel." },
  { Icon: Eraser, title: "Magic erase", detail: "Brush over an unwanted detail." },
  { Icon: Maximize, title: "Upscale", detail: "Increase resolution up to 4×." }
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
  onChange: (patch: Partial<MediaEdits>) => void
}

export function MediaOptions({ media, tool, settings, onChange: change }: MediaOptionsProps) {
  const { data, draft: p } = useOrganization()
  const ai = media === "Photo" ? photoTools : videoTools
  const { width, height } = clipStyle(settings)
  const sizes = [1080, 720].map((w) => w + " × " + clipStyle({ ...settings, width: w }).height + " px")
  const adjustment = tool === "Crop" ? "zoom" : "brightness"
  const colors = data.workspaces.find((c) => c.id === p.workspaceId)?.colors ?? []

  return (
    <>
      <div>
        <h2 className="text-[22px] font-semibold leading-8">{tool}</h2>
        {tool === "AI tools" && (
          <>
            <small className="block mt-2">AI tools aren’t connected.</small>
            <div className="mt-3">
              {ai.map(({ Icon, title, detail }) => (
                <div key={title} className="flex gap-[14px] items-center border-b min-h-[100px]">
                  <span className="bg-secondary text-secondary-foreground p-3 rounded-lg">
                    <Icon size={15} />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <small>{detail}</small>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {(tool === "Crop" || tool === "Adjust") && (
        <Label className="grid gap-4">
          {adjustment === "zoom" ? "Zoom" : "Brightness"} {settings[adjustment]}%
          <Slider
            aria-label={adjustment}
            value={[settings[adjustment]]}
            min={adjustment === "zoom" ? 100 : 20}
            max={220}
            onValueChange={(v) => change({ [adjustment]: Array.isArray(v) ? v[0] : v })}
          />
        </Label>
      )}
      {tool === "Filters" && (
        <Choice
          label="Color filter"
          options={["Original", "Mono", "Warm"]}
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
      <Label className="grid gap-2 mt-[52px] [&>div]:w-full [&_select]:w-full [&_select]:h-10">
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
