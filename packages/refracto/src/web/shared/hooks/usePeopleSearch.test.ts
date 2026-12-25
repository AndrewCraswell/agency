import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { keepFitting } from "./usePeopleSearch.ts"

const everyone = await createDemoSource().findPeople("")

const namesOf = (text: string) => {
  const { people, groups } = keepFitting(everyone, text)

  return [...people, ...groups].map(({ name }) => name)
}

describe("the names that stay while the next ones load", () => {
  it("start with what someone typed, in any word", () => {
    expect(namesOf("dais")).toEqual(["Daisy Phillips"])
    expect(namesOf("LARS")).toEqual(["Kat Larsson"])
    expect(namesOf("crew")).toEqual(["Accessibility crew"])
  })

  it("don’t include anyone who only has the letters somewhere", () => {
    expect(namesOf("hillips")).toEqual([])
  })
})
