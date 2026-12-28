import type { OpenStory } from "../screens/drawResult.ts"
import type { Pixels } from "../terminal/scalePicture.ts"

/** Each file has the name of its story. */
const FILES = import.meta.glob<string>("./pictures/*.png", { eager: true, query: "?url", import: "default" })

type StoryWithoutPicture = Omit<OpenStory, "picture">

const STORIES: readonly StoryWithoutPicture[] = [
  {
    id: "dialog--default",
    states: ["failed"],
    problem: "expected 'Submit form?' to equal 'Success'",
    modes: ["light-desktop", "dark-desktop", "light-mobile", "dark-mobile"],
    share: null
  },
  {
    id: "button--in-a-form",
    states: ["accessibility"],
    problem: "3 new issues, 1 critical",
    modes: ["light-desktop"],
    share: null
  },
  {
    id: "button--primary",
    states: ["changed"],
    problem: null,
    modes: ["light-desktop", "dark-desktop", "light-mobile"],
    share: 0.065
  },
  { id: "input--error", states: ["changed"], problem: null, modes: ["light-desktop", "dark-desktop"], share: 0.024 },
  { id: "tabs--vertical", states: ["changed"], problem: null, modes: ["light-desktop"], share: 0.011 },
  { id: "menu--nested", states: ["changed"], problem: null, modes: ["dark-desktop"], share: 0.009 },
  { id: "table--default", states: ["changed"], problem: null, modes: ["light-mobile"], share: 0.0004 },
  {
    id: "card--elevated",
    states: ["new"],
    problem: null,
    modes: ["light-desktop", "dark-desktop", "light-mobile", "dark-mobile"],
    share: null
  }
]

export const exampleCounts = { failed: 1, accessibility: 1, changed: 5, new: 1, unchanged: 310 }

/** Loads stories with their pictures. Commands read PNG files with Node, which a browser can't. */
export async function loadExampleStories(): Promise<OpenStory[]> {
  return Promise.all(
    STORIES.map(async (story) => ({ ...story, picture: await readPixels(FILES[`./pictures/${story.id}.png`]!) }))
  )
}

async function readPixels(url: string): Promise<Pixels> {
  const response = await fetch(url)
  const picture = await createImageBitmap(await response.blob())
  const { width, height } = picture
  const context = new OffscreenCanvas(width, height).getContext("2d")!
  context.drawImage(picture, 0, 0)

  return { width, height, data: context.getImageData(0, 0, width, height).data }
}
