import { describe, expect, it } from "vite-plus/test"
import { findEndOfValue, findPatterns } from "./scriptText.ts"

describe("findEndOfValue", () => {
  it.each([
    ["a string with a bracket", `"}\\"}"`],
    ["a template with values in it", "`}${{ a: `}` }.a}}`"],
    ["a regular expression with a quote", `/["'}/]/g.test(e)`],
    ["a regular expression after a condition", `function(e){if(e)/"/.test(e)}`],
    ["a regular expression after a condition that waits", `async e=>{for await(let t of e)/"/.test(t)}`],
    ["a regular expression after a block", `function(e){if(e){}/"/.test(e)}`],
    ["a regular expression after a failed attempt", `function(e){try{e()}catch{}/["'(]/.test(e)}`],
    ["a regular expression after a case with a block", `function(e){switch(e){case e?1:2:{e()}/["'(]/.test(e)}}`],
    ["a regular expression after a class", `function(e){class t extends e{}/["'(]/.test(e)}`],
    ["a regular expression after a keyword", `function(e){return/}/}`],
    ["divisions", `(e)/2+e[0]/2+{a:1}/2+"a"/2+e++/2+1./2+e.return/2`],
    ["a division of an object that depends on something", `e?{a:1}/2:{a:e?1:2}/2+"/"`],
    ["a division of a variable with a name like a keyword", `of/2+"/"`],
    ["comments", `(/* } */ e // }\n)`]
  ])("reads past %s", (_name, value) => {
    expect(findEndOfValue(`${value},next`, 0)).toBe(value.length)
    expect(findEndOfValue(`${value}}`, 0)).toBe(value.length)
  })

  it.each(["", `"open`, "(open", "`open${", "/open", "/* open", "[1", "(1]", "{1)"])(
    "doesn't guess where %j ends",
    (text) => {
      expect(findEndOfValue(text, 0) ?? text.length).toBe(text.length)
    }
  )
})

describe("findPatterns", () => {
  it("finds the regular expressions of a script, without what only looks like one", () => {
    const script = `(()=>{var a=1/2/3,b="/no/";/* /no/ */if(!/^[5-9]$/.test(a))b=\`/no/\${/[/]x/gi.test(b)}\`})();`

    expect(findPatterns(script)).toEqual([/^[5-9]$/, /[/]x/i])
  })

  it("finds the same text again, although the pattern goes on from its last match", () => {
    const [pattern] = findPatterns("/5/g")!

    expect([pattern!.test("5"), pattern!.test("5")]).toEqual([true, true])
  })

  it.each(["(/5/", "/5", "/(/.test(e)"])("doesn't guess what %j has", (script) => {
    expect(findPatterns(script)).toBeNull()
  })
})
