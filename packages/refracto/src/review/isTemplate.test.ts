import { expect, it } from "vite-plus/test"
import { isTemplate } from "./isTemplate.ts"

it.each(["__PACKAGE_NAME__", "@shop/__name__", "{{ dashCase name }}", "@shop/<%= name %>", "${name}", "%APP_NAME%"])(
  "knows a template by the placeholder in its name: %s",
  (name) => {
    expect(isTemplate(name, ["package.json"])).toBe(true)
  }
)

it.each(["shop", "@shop/ui-kit", "my_app", "@shop/template", "Shop App", "lib__internal"])(
  "takes any other name as a package: %s",
  (name) => {
    expect(isTemplate(name, ["package.json", "package.json.hbs"])).toBe(false)
  }
)

it("knows a template by the ending of its package file", () => {
  expect(isTemplate(null, ["README.md", "package.json.hbs"])).toBe(true)
  expect(isTemplate(null, ["README.md", "package.json.md"])).toBe(false)
})
