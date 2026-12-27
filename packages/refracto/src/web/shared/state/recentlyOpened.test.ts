import { beforeEach, expect, it } from "vite-plus/test"
import { useRecentlyOpened, type OpenedResult } from "./recentlyOpened.ts"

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
    company: null
  }
}

const open = (...results: readonly OpenedResult[]) => results.forEach(useRecentlyOpened.getState().add)

beforeEach(() => useRecentlyOpened.setState({ opened: [] }))

it("keeps a team while someone goes through many stories", () => {
  open(team, createStory("one"), createStory("two"), createStory("three"), createStory("four"))

  expect(useRecentlyOpened.getState().opened).toEqual([
    createStory("four"),
    createStory("three"),
    createStory("two"),
    team
  ])
})

it("has everything once, as it was the last time", () => {
  open(createStory("one", "1041"), team, createStory("one", "1042"))

  expect(useRecentlyOpened.getState().opened).toEqual([createStory("one", "1042"), team])
})
