import { expect, it } from "vite-plus/test"
import { writeWorkflow, joinLines } from "../SetupPage/workflow/writeWorkflow.ts"
import { findJob, listJobIds } from "./findJob.ts"

const options = {
  folder: "packages/shop",
  mainBranch: "main",
  dashboardUrl: "https://refracto.example.com/projects/shop",
  captureOn: null,
  existing: null
}

it("finds the job in the file that Refracto writes, also next to another project's", () => {
  const first = joinLines(writeWorkflow(options))

  const both = joinLines(
    writeWorkflow({
      ...options,
      folder: "apps/admin",
      dashboardUrl: "https://refracto.example.com/projects/admin",
      existing: first
    })
  )

  expect(findJob(first, "/projects/shop")).toBe("shop")
  expect(findJob(both, "/projects/shop")).toBe("shop")
  expect(findJob(both, "/projects/admin")).toBe("admin")
  expect(findJob(both, "/projects/other")).toBeNull()
  // The end of another project's address isn't enough.
  expect(findJob(both, "/projects/min")).toBeNull()
  expect(listJobIds(both)).toEqual(["shop", "admin"])
})

it("takes the name that someone gave the job", () => {
  const file = [
    "name: Pictures",
    "on:",
    "  pull_request:",
    "jobs:",
    "    # Checks the code first.",
    "    lint:",
    "        name: Lint",
    "        steps:",
    "            - name: Install",
    "",
    '    "shop":',
    "        name: 'The shop''s pictures' # As the team calls it.",
    "        with:",
    "            name: something-else",
    '            dashboard: "https://refracto.example.com/projects/shop/" # The dashboard.',
    "permissions:",
    "    dashboard: https://refracto.example.com/projects/late"
  ].join("\r\n")

  expect(listJobIds(file)).toEqual(["lint", "shop"])
  expect(findJob(file, "/projects/shop")).toBe("The shop's pictures")
  expect(findJob(file, "/projects/late")).toBeNull()
})

it("finds nothing in a file without jobs", () => {
  expect(findJob("", "/projects/shop")).toBeNull()
  expect(listJobIds("name: Empty")).toEqual([])
})
