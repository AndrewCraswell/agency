export type MediaEdits = {
  ratio: string
  zoom: number
  brightness: number
  filter: string
  overlay: string
  color: string
  width: number
}

export type ClipEdits = MediaEdits & {
  range: number[]
  muted: boolean
}

export function clipStyle(settings: MediaEdits) {
  const mono = settings.filter === "Mono" ? "grayscale(1)" : ""
  const warmth = settings.filter === "Warm" ? "sepia(.4)" : ""
  const filter = "brightness(" + settings.brightness + "%) " + mono + warmth
  const [w, h] = settings.ratio.split(" ")[0].split(":").map(Number)
  const height = Math.round((settings.width * h) / w)

  return { filter, height, width: settings.width }
}

function download(blob: Blob, name: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export function drawOverlay(ctx: CanvasRenderingContext2D, settings: MediaEdits) {
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.font = "bold " + width / 14 + "px sans-serif"
  ctx.textAlign = "center"
  ctx.fillStyle = settings.color
  ctx.shadowColor = "black"
  ctx.shadowBlur = 6
  ctx.fillText(settings.overlay, width / 2, height * 0.85, width * 0.9)
  ctx.restore()
}

export function frame(video: HTMLVideoElement | HTMLImageElement, settings: MediaEdits) {
  const canvas = document.createElement("canvas")
  const { filter, height, width } = clipStyle(settings)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")

  if (!ctx) {
    throw new Error("Canvas unavailable")
  }

  const naturalWidth = video instanceof HTMLImageElement ? video.naturalWidth : video.videoWidth
  const naturalHeight = video instanceof HTMLImageElement ? video.naturalHeight : video.videoHeight
  const scale = (Math.max(width / naturalWidth, height / naturalHeight) * settings.zoom) / 100

  const w = naturalWidth * scale,
    h = naturalHeight * scale

  function paint() {
    if (!ctx) {
      return
    }

    ctx.filter = filter
    ctx.drawImage(video, (width - w) / 2, (height - h) / 2, w, h)
    ctx.filter = "none"
    drawOverlay(ctx, settings)
  }

  paint()

  return { canvas, paint }
}

export async function saveCover(video: HTMLVideoElement, settings: ClipEdits) {
  const { canvas } = frame(video, settings)
  const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92))

  if (!file) {
    throw new Error("No frame")
  }

  download(file, "cover.jpg")
}

export async function exportClip(src: string, settings: ClipEdits, signal: AbortSignal) {
  signal.throwIfAborted()
  const video = document.createElement("video")
  const audio = settings.muted ? undefined : new AudioContext()
  const [start, end] = settings.range
  const tracks: MediaStreamTrack[] = []

  try {
    if (audio) {
      const output = audio.createMediaStreamDestination()
      audio.createMediaElementSource(video).connect(output)
      tracks.push(...output.stream.getAudioTracks())
      await audio.resume()
    }

    video.muted = settings.muted
    signal.throwIfAborted()
    await new Promise<void>((resolve, reject) => {
      const cancel = () => reject(signal.reason)
      signal.addEventListener("abort", cancel, { once: true })
      video.onerror = () => {
        signal.removeEventListener("abort", cancel)
        reject(new Error("No video"))
      }

      video.onloadedmetadata = () => {
        video.currentTime = start
      }

      video.onseeked = () => {
        signal.removeEventListener("abort", cancel)
        resolve()
      }

      video.src = src
    })
    signal.throwIfAborted()
    const { canvas, paint } = frame(video, settings)
    tracks.push(...canvas.captureStream(30).getVideoTracks())
    const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: "video/webm" })
    const chunks: Blob[] = []
    await new Promise<void>((resolve, reject) => {
      let timer = 0

      function stop() {
        clearInterval(timer)

        if (recorder.state !== "inactive") {
          recorder.stop()
        }

        video.pause()
      }

      signal.addEventListener("abort", stop, { once: true })
      recorder.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.push(e.data)
        }
      }

      recorder.onstop = () => {
        signal.removeEventListener("abort", stop)
        resolve()
      }

      recorder.onerror = () => {
        stop()
        reject(new Error("Recording failed"))
      }

      video.onerror = () => {
        stop()
        reject(new Error("Unreadable frame"))
      }

      video.onended = stop
      recorder.start()
      timer = window.setInterval(() => {
        paint()

        if (video.currentTime >= end) {
          stop()
        }
      }, 1000 / 30)
      video.play().catch((error) => {
        stop()
        reject(error)
      })
    })
    signal.throwIfAborted()

    if (!chunks.length) {
      throw new Error("Empty recording")
    }

    const output = new Blob(chunks, { type: "video/webm" })
    download(output, "clip.webm")

    return output
  } finally {
    for (const track of tracks) {
      track.stop()
    }

    video.pause()
    video.onerror = null
    video.removeAttribute("src")
    video.load()
    await audio?.close()
  }
}
