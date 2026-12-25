import { describe, expect, it } from "vite-plus/test"
import { sampleProblem } from "../../testing/samples.ts"
import { describeFixes, toCsv } from "./describeIssues.ts"

const { problem, issue } = sampleProblem("contrast")

describe("copying a fix", () => {
  it("names the file and both lines", () => {
    const { file, remove, add } = issue.fix!

    expect(describeFixes(problem, [issue])).toContain(`In ${file}, replace\n  ${remove}\nwith\n  ${add}`)
  })

  it("says what is wrong and where to read more when there is no fix", () => {
    const text = describeFixes(problem, [{ ...issue, fix: null }])

    expect(text).toContain(issue.html)
    expect(text).toContain(problem.url)
  })
})

describe("exporting a spreadsheet", () => {
  it("quotes text, and never lets a cell run as a formula", () => {
    const csv = toCsv([{ ...problem, title: `=HYPERLINK("https://example.com")`, issues: [issue] }])

    expect(csv.split("\n")).toHaveLength(2)
    expect(csv).toContain(`"'=HYPERLINK(""https://example.com"")"`)
  })
})
