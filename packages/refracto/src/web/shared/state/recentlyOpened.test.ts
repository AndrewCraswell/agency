import { beforeEach, expect, it } from "vite-plus/test"
import { projectKeyOf, useRecentlyOpened, type OpenedResult } from "./recentlyOpened.ts"

const createStory = (id: string, runId = "1042"): OpenedResult => ({
  kind: "stories",
  story: {
    id,
    name: "default",
    component: { id: "button", kind: "Actions", name: "Button" },
    openChange: { runId, changeId: id }
  },
  picture: null
})

const team: OpenedResult = {
  kind: "teams",
  team: {
    id: "booking",
    name: "Booking",
    position: 0,
    isMine: true,
    people: [],
    repositoryCount: 1,
    projectCount: 3,
    organization: null
  }
}

const web = projectKeyOf({ folder: "C:/src/web", name: "web" })
const shop = projectKeyOf({ folder: "C:/src/shop", name: "web" })

const open = (project: string, ...results: readonly OpenedResult[]) =>
  results.forEach((result) => useRecentlyOpened.getState().add(project, result))

beforeEach(() => useRecentlyOpened.setState({ opened: {} }))

it("keeps a team while someone goes through many stories", () => {
  open(web, team, createStory("one"), createStory("two"), createStory("three"), createStory("four"))

  expect(useRecentlyOpened.getState().opened[web]).toEqual([
    createStory("four"),
    createStory("three"),
    createStory("two"),
    team
  ])
})

it("has everything once, as it was the last time", () => {
  open(web, createStory("one", "1041"), team, createStory("one", "1042"))

  expect(useRecentlyOpened.getState().opened[web]).toEqual([createStory("one", "1042"), team])
})

it("keeps the projects that someone opens at the same address apart", () => {
  open(web, team, createStory("one"))
  open(shop, createStory("two"))

  expect(useRecentlyOpened.getState().opened).toEqual({
    [web]: [createStory("one"), team],
    [shop]: [createStory("two")]
  })
})
