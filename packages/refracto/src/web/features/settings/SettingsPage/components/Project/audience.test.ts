import { expect, it } from "vite-plus/test"
import type { ProjectDetails } from "../../../../../../review/model.ts"
import { describeAudience } from "./audience.ts"

const DETAILS: ProjectDetails = {
  id: "booking",
  name: "Contoso Air booking",
  repository: "contoso/web-ui",
  isPrivate: true,
  folder: "",
  organization: {
    name: "Contoso",
    teams: [
      { id: "booking", name: "Booking", isMine: true },
      { id: "accessibility", name: "Accessibility", isMine: false }
    ]
  },
  teamIds: [],
  isOpenToEveryone: false,
  canChange: true
}

it.each([
  [{ isOpenToEveryone: true, teamIds: ["booking"] }, "Everyone at Contoso"],
  [{ teamIds: ["accessibility", "booking"] }, "Booking, Accessibility"],
  [{}, "Only admins"]
])("says who can open a project with %o", (change, text) => {
  expect(describeAudience({ ...DETAILS, ...change })).toBe(text)
})
