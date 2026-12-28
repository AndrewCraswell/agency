import { expect, it } from "vite-plus/test"
import { readDomain } from "./organizationDomains.ts"

it.each([
  ["contoso.com", "contoso.com"],
  [" Contoso.COM ", "contoso.com"],
  ["@contoso.com", "contoso.com"],
  ["ada@mail.contoso.com", "mail.contoso.com"],
  ["https://contoso.com/about", "contoso.com"],
  ["münchen.example", "xn--mnchen-3ya.example"]
])("reads the domain in %j", (text, domain) => {
  expect(readDomain(text)).toEqual({ domain, problem: null })
})

it.each(["", "contoso", "contoso .com", "192.168.0.1", "-contoso.com", "contoso..com"])("refuses %j", (text) => {
  expect(readDomain(text)).toEqual({ domain: null, problem: "Enter a domain, such as contoso.com." })
})

it("refuses a domain where anyone can get an address", () => {
  expect(readDomain("ada@gmail.com").problem).toBe("Anyone can have a gmail.com address. Use your organization’s own.")
})

it("knows the endings of a provider for each country", () => {
  expect(["yahoo.co.uk", "outlook.de", "live.com.au"].map((name) => readDomain(name).domain)).toEqual([
    null,
    null,
    null
  ])
  expect(readDomain("live.contoso.com").domain).toBe("live.contoso.com")
})
