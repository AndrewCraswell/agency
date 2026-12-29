import type { Stabilizer } from "../../contracts/stabilizer.ts"
import type { BrowserClock } from "../browserClock.ts"

/**
 * Stops every video, and shows its poster. Without one it shows its first frame, or a gray area if it can't be played.
 * Nothing happens to a video until the story has finished, so a play function can start one and wait for its events.
 */
export const videos: Stabilizer = {
  beforePage: prepareVideos,
  async whenFinished() {
    function findVideos(root: Document | ShadowRoot): HTMLVideoElement[] {
      const nested = [...root.querySelectorAll("*")].flatMap((element) =>
        element.shadowRoot ? findVideos(element.shadowRoot) : []
      )

      return [...root.querySelectorAll("video"), ...nested]
    }

    await Promise.all(findVideos(document).map(async (video) => globalThis.__REFRACTO_VIDEOS__?.hold(video)))
  },
  beforePicture: () => globalThis.__REFRACTO_VIDEOS__?.lock(),
  isStill: () => globalThis.__REFRACTO_VIDEOS__?.areStill() ?? true,
  beforeAccessibilityCheck: () => globalThis.__REFRACTO_VIDEOS__?.release()
}

/** What `prepareVideos` keeps in the page. The accessibility check reads it too. */
export interface StillVideos {
  /**
   * Stops a video, and shows its poster. Without one it shows its first frame, or a gray area if it can't be played. Waits
   * for a video that is still loading.
   */
  hold(video: HTMLVideoElement): Promise<void>
  /** Keeps the videos from starting again while the page is drawn. */
  lock(): void
  /** Whether every video is still where `hold` left it. */
  areStill(): boolean
  /** Takes everything off the page again that `hold` added to it. */
  release(): void
  /** Whether a video can't be played, so that nothing should wait for it. */
  hasUnplayable(): boolean
}

function prepareVideos() {
  if (window.top !== window) {
    return
  }

  /** How long to wait for a video that neither loads nor fails. */
  const limitMs = 3000
  const clock: BrowserClock = globalThis.__REFRACTO_CLOCK__

  interface Poster {
    url: string
    width: number
    height: number
  }

  interface HeldVideo {
    /** Connects the video with its styles. */
    id: string
    /** The values that the page gave to the attributes that change here. */
    attributes: Map<string, string | null>
    /** When to stop waiting for the video. */
    deadline: number
    /** The file that has been at its first frame since it loaded. */
    rewoundFile: string | null
    /** What the picture shows of it now. Null when that has to be worked out again. */
    look: string | null
  }

  const marker = "data-refracto-video"
  const held = new Map<HTMLVideoElement, HeldVideo>()
  /** The videos whose first frame may still be missing on the screen. */
  const asking = new Set<HTMLVideoElement>()
  const rules = new Map<string, string>()
  const sheet = new CSSStyleSheet()
  const posters = new Map<string, Promise<Poster | null>>()

  const icon = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="#616161" stroke-width="2"><path d="M2.5 3.9v24.2a2.1 2.1 0 0 0 3.1 1.85l22.8-12.1a2.1 2.1 0 0 0 0-3.7L5.6 2.05A2.1 2.1 0 0 0 2.5 3.9z"/></svg>`
  )}`

  function setRule(id: string, rule: string) {
    rules.set(id, rule)
    sheet.replaceSync([...rules.values()].join("\n"))
  }

  function setAttribute(video: HTMLVideoElement, { attributes }: HeldVideo, name: string, value: string) {
    if (!attributes.has(name)) {
      attributes.set(name, video.getAttribute(name))
    }

    video.setAttribute(name, value)
  }

  async function waitFor(isDone: () => boolean, deadline: number) {
    while (!isDone() && clock.now() < deadline) {
      await clock.wait(10)
    }
  }

  async function nextFrames() {
    for (let frame = 0; frame < 2; frame += 1) {
      await clock.nextFrame()
    }
  }

  function remember(video: HTMLVideoElement): HeldVideo {
    const known = held.get(video)

    if (known) {
      return known
    }

    const state: HeldVideo = {
      id: String(held.size + 1),
      attributes: new Map(),
      deadline: clock.now() + limitMs,
      rewoundFile: null,
      look: null
    }

    held.set(video, state)

    return state
  }

  /** Loads a poster. Returns null if it can't be shown. */
  async function loadPoster(url: string): Promise<Poster | null> {
    const image = new Image()
    image.src = url
    let isDecoded: boolean | null = null
    image.decode().then(
      () => (isDecoded = true),
      () => (isDecoded = false)
    )
    await waitFor(() => isDecoded !== null, clock.now() + limitMs)

    return isDecoded ? { url, width: image.naturalWidth, height: image.naturalHeight } : null
  }

  function findPoster({ poster }: HTMLVideoElement): Promise<Poster | null> | null {
    if (!poster) {
      return null
    }

    const loaded = posters.get(poster) ?? loadPoster(poster)
    posters.set(poster, loaded)

    return loaded
  }

  /** Whether more of the video will come. One that starts by itself does so when it has enough, and then sends events. */
  function isLoading(video: HTMLVideoElement): boolean {
    const { currentTime, error, networkState, paused, preload, readyState } = video
    const waitsForPlay = preload === "none" && paused && readyState === HTMLMediaElement.HAVE_NOTHING

    return (
      !error &&
      !waitsForPlay &&
      currentTime === 0 &&
      readyState < HTMLMediaElement.HAVE_ENOUGH_DATA &&
      networkState !== HTMLMediaElement.NETWORK_EMPTY &&
      networkState !== HTMLMediaElement.NETWORK_NO_SOURCE
    )
  }

  /** The browser draws a poster only until a video starts. As a background, it is there whether the video started or not. */
  function posterRule(video: HTMLVideoElement, { url, width, height }: Poster): string {
    const { objectFit, objectPosition } = getComputedStyle(video)
    const isLarger = width > video.clientWidth || height > video.clientHeight

    const sizes = new Map(
      Object.entries({
        cover: "cover",
        fill: "100% 100%",
        none: "auto",
        "scale-down": isLarger ? "contain" : "auto"
      } satisfies Record<string, string>)
    )

    return `
      object-position: -100000px 0 !important;
      background-image: url(${JSON.stringify(url)}) !important;
      background-origin: content-box !important;
      background-position: ${objectPosition} !important;
      background-repeat: no-repeat !important;
      background-size: ${sizes.get(objectFit) ?? "contain"} !important;`
  }

  /** A page can replace its stylesheets, so this looks again each time. */
  function addStyles(root: Node) {
    if ((root instanceof Document || root instanceof ShadowRoot) && !root.adoptedStyleSheets.includes(sheet)) {
      root.adoptedStyleSheets.push(sheet)
    }
  }

  function draw(video: HTMLVideoElement, { id }: HeldVideo, poster: Poster | null, isPlayable: boolean) {
    const selector = `video[${marker}="${id}"]`
    const controls = `${selector}::-webkit-media-controls`
    const hidden = `${controls} { display: none !important }`

    // The browser fades its controls in and out. Taking them away for a moment ends that. It also takes away the rule from
    // an earlier draw, so `posterRule` reads the position that the story gave the video.
    setRule(id, hidden)
    video.getBoundingClientRect()

    if (!poster && !isPlayable) {
      const background = `#e6e6e6 url("${icon}") 50% 50% / min(32px, 50%) min(32px, 50%) no-repeat`
      // The first frame can still arrive, and would cover the gray area.
      const withoutFrame = "object-position: -100000px 0 !important"
      setRule(id, `${selector} { background: ${background} !important; ${withoutFrame} } ${hidden}`)

      return
    }

    // The loading ring keeps turning for a while after a video has loaded. Only the bar with the buttons should show.
    const withoutRing = `
      ${controls} { visibility: hidden !important }
      ${controls}-enclosure { visibility: visible !important }`

    // The bar for the time also shows how much of a file has arrived, which is never the same twice for a long video.
    const plainBar = `
      ${controls}-timeline {
        content-visibility: hidden !important;
        background: linear-gradient(#b3b3b3 0 0) 50% 50% / 100% 4px no-repeat content-box !important;
      }`

    setRule(
      id,
      `${poster ? `${selector} { ${posterRule(video, poster)} }` : ""} ${withoutRing} ${isPlayable ? plainBar : ""}`
    )
  }

  /** Some components start a video again as soon as it stops. */
  function preventPlaying(video: HTMLVideoElement) {
    video.play = () => Promise.resolve()
  }

  /** A live stream, for example from a camera, has no beginning to go back to. */
  function canRewind({ readyState, srcObject }: HTMLVideoElement): boolean {
    return readyState >= HTMLMediaElement.HAVE_METADATA && !srcObject
  }

  /**
   * Chromium drops a frame while the one before it is still on its way to the screen, and then the old one stays for a
   * second. It only tries again when the page asks for the next frame. Nothing tells whether that worked, and a page that is
   * slow to draw can need many tries, so this goes on until `release`.
   */
  async function askForFrames(video: HTMLVideoElement) {
    if (asking.has(video)) {
      return
    }

    asking.add(video)

    while (asking.has(video)) {
      const request = video.requestVideoFrameCallback(() => undefined)
      await clock.nextFrame()
      video.cancelVideoFrameCallback(request)
    }
  }

  async function rewind(video: HTMLVideoElement) {
    void askForFrames(video)
    video.currentTime = 0
    await waitFor(() => !video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA, clock.now() + limitMs)
  }

  async function hold(video: HTMLVideoElement) {
    const state = remember(video)

    if (video.getAttribute("loading") === "lazy") {
      setAttribute(video, state, "loading", "eager")
    }

    const poster = await findPoster(video)

    // Without this, the browser shows nothing until someone presses play.
    if (!poster && video.preload === "none") {
      setAttribute(video, state, "preload", "metadata")
    }

    await waitFor(() => !isLoading(video), state.deadline)

    const isPlaying = !video.paused
    // Each file goes to its start once, even if it is there already. Chromium doesn't always draw the first frame of a
    // video that hasn't moved, when its poster is broken or when it is outside the visible part of the page.
    const needsRewind = canRewind(video) && (video.currentTime !== 0 || state.rewoundFile !== video.currentSrc)

    if (isPlaying) {
      video.pause()
      preventPlaying(video)
    }

    if (needsRewind) {
      await rewind(video)
      state.rewoundFile = video.currentSrc
    }

    if (isPlaying || needsRewind) {
      state.look = null
      // The browser's controls react to the events of the video.
      await nextFrames()
    }

    // Without any file, the empty space is how the story looks.
    if (!poster && video.networkState === HTMLMediaElement.NETWORK_EMPTY) {
      return
    }

    const isPlayable = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
    const look = JSON.stringify([poster?.url, isPlayable])
    addStyles(video.getRootNode())

    if (look !== state.look) {
      setAttribute(video, state, marker, state.id)
      draw(video, state, poster, isPlayable)
      state.look = look
    }
  }

  globalThis.__REFRACTO_VIDEOS__ = {
    hold,
    lock: () => [...held.keys()].forEach(preventPlaying),
    areStill: () =>
      [...held.keys()].every(
        (video) => !video.isConnected || (video.paused && (video.currentTime === 0 || !canRewind(video)))
      ),
    release() {
      asking.clear()
      sheet.replaceSync("")

      for (const [video, { attributes }] of held) {
        for (const [name, value] of attributes) {
          if (value === null) {
            video.removeAttribute(name)
          } else {
            video.setAttribute(name, value)
          }
        }

        attributes.clear()
      }
    },
    hasUnplayable: () => [...held.keys()].some(({ readyState }) => readyState === HTMLMediaElement.HAVE_NOTHING)
  }
}
