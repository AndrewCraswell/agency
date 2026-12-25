import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "@playwright/test"
import catalog from "../src/catalog.json" with { type: "json" }
import { openView, requireSandbox, sandbox } from "./view.mjs"

const output = process.env.OUTSTAND_CAPTURE ?? "tests/results"

await requireSandbox()

mkdirSync(output, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
const failures = []
const filter = new RegExp(process.argv[2] ?? ".")
const queue = Object.keys(catalog).filter((id) => filter.test(id))

assert.ok(queue.length, "No matching desktop views")

async function worker() {
  const page = await browser.newPage({ reducedMotion: "reduce", baseURL: sandbox })
  let active = ""
  page.setDefaultTimeout(45000)
  page.on("pageerror", (e) => failures.push([active, e.message]))
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("401 (Unauthorized)")) {
      failures.push([active, m.text().slice(0, 240)])
    }
  })
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("/api/organization")) {
      failures.push([active, r.url(), r.status()])
    }
  })

  while (queue.length) {
    const id = queue.shift()
    active = id

    try {
      await openView(page, id)

      const nodes = await page.evaluate(() => {
        return Array.from(
          document.querySelectorAll("[data-slot],h1,h2,h3,button,input,textarea,img,select,table"),
          (e) => {
            const r = e.getBoundingClientRect(),
              s = getComputedStyle(e)

            return {
              name: e.getAttribute("aria-label") || e.getAttribute("alt") || e.innerText?.slice(0, 80) || "",
              kind: e.getAttribute("data-slot") || e.tagName,
              box: [r.x, r.y, r.width, r.height],
              font: s.fontSize,
              color: s.color,
              overflow: e.scrollWidth > e.clientWidth + 3
            }
          }
        )
      })

      await page.screenshot({ path: join(output, id + ".png"), animations: "disabled" })
      assert.ok(nodes.length > 0)
      writeFileSync(join(output, id + ".json"), JSON.stringify(nodes))
      process.stdout.write([id, nodes.length].join(" ") + "\n")
    } catch (e) {
      failures.push([id, e.message.slice(0, 300)])
    }
  }
}

try {
  await Promise.all([worker(), worker(), worker()])
} finally {
  await browser.close()
}

if (failures.length) {
  console.error("Failures", failures.length, failures.slice(0, 5))
  process.exitCode = 1
}
