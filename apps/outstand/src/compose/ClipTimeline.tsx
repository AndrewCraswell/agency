import { Label } from "@buildkitgg/shadcn/label"
import { Slider } from "@buildkitgg/shadcn/slider"
import { useRef, useEffect } from "react"

export function clipTime(value: number) {
  return [Math.floor(value / 60), Math.floor(value % 60)].map((n) => String(n).padStart(2, "0")).join(":")
}

function drawThumbnails(canvas: HTMLCanvasElement, src: string, duration: number) {
  const video = document.createElement("video")
  video.muted = true
  let i = 0

  const advance = () => {
    video.currentTime = ((i + 0.5) * duration) / 14
  }

  video.onloadedmetadata = advance
  video.onseeked = () => {
    const size = Math.min(video.videoWidth, video.videoHeight)
    canvas
      .getContext("2d")
      ?.drawImage(
        video,
        (video.videoWidth - size) / 2,
        (video.videoHeight - size) / 2,
        size,
        size,
        i * 128,
        0,
        125,
        126
      )

    if (++i < 14) {
      advance()
    }
  }

  video.src = src

  return () => {
    video.onloadedmetadata = null
    video.onseeked = null
    video.removeAttribute("src")
    video.load()
  }
}

async function drawWaveform(canvas: HTMLCanvasElement, src: string, signal: AbortSignal) {
  const response = await fetch(src, { signal })

  if (Number(response.headers.get("Content-Length")) > 32_000_000) {
    return
  }

  const data = await response.arrayBuffer()

  if (signal.aborted || data.byteLength > 32_000_000) {
    return
  }

  const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(data)
  const samples = audio.getChannelData(0)
  const ctx = canvas.getContext("2d")

  if (!ctx || signal.aborted) {
    return
  }

  const bins = 140
  const step = Math.ceil(samples.length / bins)

  const peaks = Array.from({ length: bins }, (_, i) => {
    let peak = 0

    for (let j = i * step; j < Math.min(samples.length, (i + 1) * step); j++) {
      peak = Math.max(peak, Math.abs(samples[j]))
    }

    return peak
  })

  const max = Math.max(...peaks, 0.0001)
  ctx.fillStyle = "#9585ff"
  peaks.forEach((p, i) => {
    const height = (p / max) * canvas.height
    ctx.fillRect((i * canvas.width) / bins, (canvas.height - height) / 2, 6, height)
  })
}

export function ClipTimeline({
  assetBase,
  src,
  duration,
  time,
  seek,
  range
}: {
  assetBase: string
  src: string
  duration: number
  time: number
  seek: (t: number) => void
  range: number[]
}) {
  const frames = useRef<HTMLCanvasElement>(null)
  const waveform = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (assetBase || !src || !duration || !frames.current || !waveform.current) {
      return
    }

    const abort = new AbortController()
    const stop = drawThumbnails(frames.current, src, duration)

    if (duration < 600) {
      void drawWaveform(waveform.current, src, abort.signal).catch(() => {
        /* Silent clips and unsupported audio codecs have no waveform. */
      })
    }

    return () => {
      stop()
      abort.abort()
    }
  }, [src, duration, assetBase])

  return (
    <div className="relative grid gap-7 ml-1 -mr-2">
      {assetBase ? (
        <>
          <img src={assetBase + "-timeline.webp"} alt="" className="w-full h-[63px] rounded" />
          <img src={assetBase + "-waveform.webp"} alt="" className="w-full h-[38px]" />
        </>
      ) : (
        <>
          <canvas width="1792" height="126" ref={frames} className="w-full h-[63px] bg-muted rounded" />
          <canvas width="1792" height="76" ref={waveform} className="w-full h-[38px]" />
        </>
      )}
      {duration > 0 && (
        <>
          <div
            className="absolute inset-y-0 left-0 bg-background/65"
            style={{ width: (range[0] / duration) * 100 + "%" }}
          />
          <div
            className="absolute inset-y-0 right-0 bg-background/65"
            style={{ width: (1 - range[1] / duration) * 100 + "%" }}
          />
          <div className="absolute -top-5 bottom-0 w-0.5 bg-primary" style={{ left: (time / duration) * 100 + "%" }} />
          <Label className="absolute inset-0">
            <span className="sr-only">Playback position</span>
            <Slider
              className="grid h-full cursor-pointer opacity-0 focus-within:opacity-100"
              value={[time]}
              min={0}
              max={duration}
              step={0.01}
              onValueChange={(v) => seek(Array.isArray(v) ? v[0] : v)}
            />
          </Label>
        </>
      )}
    </div>
  )
}
