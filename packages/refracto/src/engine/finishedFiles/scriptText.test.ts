import { describe, expect, it } from "vite-plus/test"
import { findEndOfValue, normalizeScript } from "./scriptText.ts"

describe("findEndOfValue", () => {
  it.each([
    ["a string with a bracket", `"}\\"}"`],
    ["a template with values in it", "`}${{ a: `}` }.a}}`"],
    ["a regular expression with a quote", `/["'}/]/g.test(e)`],
    ["a regular expression after a condition", `function(e){if(e)/"/.test(e)}`],
    ["a regular expression after a block", `function(e){if(e){}/"/.test(e)}`],
    ["a regular expression after a keyword", `function(e){return/}/}`],
    ["divisions", `(e)/2+e[0]/2+{a:1}/2+"a"/2+e++/2`],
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

describe("normalizeScript", () => {
  it.each([
    ["variables", "function(e,t){let n=e+t;return n}", "function(t,n){let r=t+n;return r}"],
    ["a property with the name of its variable", "f({e:e,x:[e]})", "f({e:t,x:[t]})"],
    ["values in a template", "`e${e}`", "`e${t}`"],
    ["variables after a spread", "[...e]", "[...t]"],
    ["comments", "e(/* one */1)", "e(/* two */1)"]
  ])("doesn't mind other names for %s", (_name, left, right) => {
    expect(normalizeScript(left)).toBe(normalizeScript(right))
  })

  it.each([
    ["which variable is used", "(e,t)=>e", "(e,t)=>t"],
    ["a word in a string", `"no"`, `"ok"`],
    ["a word in a template", "`no${e}`", "`ok${e}`"],
    ["a word in a regular expression", "/no/", "/ok/"],
    ["a property that is read", "e.a", "e.b"],
    ["a property that may be missing", "e?.a", "e?.b"],
    ["a property in an object", "({a:1})", "({b:1})"],
    ["a property after a spread", "({...e,a:1})", "({...e,b:1})"],
    ["a property in a list of parameters", "({a:e})=>e", "({b:e})=>e"],
    ["a property that is short for a variable", "({a})=>a", "({b})=>b"],
    ["a property with a default value", "({a=1})=>a", "({b=1})=>b"],
    ["a method", "({a(){}})", "({b(){}})"],
    ["a method that waits", "({async a(){}})", "({async b(){}})"],
    ["a value that is asked for", "({get a(){return 1}})", "({get b(){return 1}})"],
    ["a method of a class", "class e{a(){}}", "class e{b(){}}"],
    ["a second method of a class", "class e{x(){}a(){}}", "class e{x(){}b(){}}"],
    [
      "a method of a class in a block",
      "switch(e){case 1:{class t{x(){}a(){}}}}",
      "switch(e){case 1:{class t{x(){}b(){}}}}"
    ],
    ["a field of a class", "class e extends t{a=1}", "class e extends t{b=1}"],
    ["a static field", "class e{static a=1}", "class e{static b=1}"],
    ["a private field", "class e{#a=1;t(){this.#a}}", "class e{#b=1;t(){this.#b}}"],
    ["a property after one called class", "({class:e,s:{a:1}})", "({class:e,s:{b:1}})"],
    ["a keyword", "for(e of t){}", "for(e in t){}"],
    ["a number", "e(12)", "e(13)"]
  ])("notices %s", (_name, left, right) => {
    expect(normalizeScript(left)).not.toBe(normalizeScript(right))
  })

  it("leaves text as it is when it isn't JavaScript", () => {
    expect(normalizeScript("e /* open")).toBe("e /* open")
  })
})
