import { createHash } from "node:crypto"
import type { BrowserName } from "@better-apps/refracto/contracts/captureRunner"
import type { Browser } from "playwright"

/**
 * The hash of the test page's picture, as every computer should draw it. The files in the image can't differ, but the
 * browser picks some of its drawing code to suit the processor.
 */
const CHROMIUM = "85ade02a9931e396e8d3a60e0ba55dc8181247088e42cb2a88e616b006d86f47"

export const expectedDrawing: Record<BrowserName, string> = {
  chromium: CHROMIUM,
  edge: CHROMIUM,
  firefox: "58bb0ca8615565821285a4440effdcaf3ebadd7bfd3c8277a0765d1ec4a40a73",
  webkit: "9b909bd09d34dad942dd97766d977e343711f63ed6da46701aa9b226bf30f0e1"
}

const FAMILIES = ["sans-serif", "serif", "monospace"]

const SQUARES =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='97' height='97'%3E%3Cpath d='M0 0h48v48H0zM48 48h49v49H48z' fill='%2305c'/%3E%3Ccircle cx='60' cy='30' r='23' fill='%23e40'/%3E%3C/svg%3E"

/** Text, blending, blur, rotation, and a resized picture: what processors are most likely to round differently. */
const TEST_PAGE = `<!doctype html>
<body style="margin: 16px; background: #fff; color: #242424">
  ${FAMILIES.map((family) => `<p style="font: 14px ${family}">Hamburgefonstiv <b>0123</b> fi Ωж 漢字 🙂</p>`).join("\n")}
  <img src="${SQUARES}" style="width: 61px; height: 43px; transform: rotate(7deg)">
  <div style="width: 210px; height: 61px; margin: 20px; border-radius: 17px; opacity: 0.83;
    background: conic-gradient(from 30deg, #f06, #48f, #0c7, #f06); box-shadow: 0 6px 21px rgb(0 0 0 / 40%);
    transform: rotate(3deg)"></div>
  <div style="width: 210px; height: 40px; background: linear-gradient(77deg, #123, #fe9); filter: blur(1.7px)"></div>
</body>`

/** Stops the run if this computer draws a test page differently, because none of its pictures would match then. */
export async function checkDrawing(browser: Browser, expected: string): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 320, height: 360 }, deviceScaleFactor: 1 })

  try {
    await page.setContent(TEST_PAGE)

    const found = createHash("sha256")
      .update(await page.screenshot())
      .digest("hex")

    if (found !== expected) {
      throw new Error(
        `This computer draws Refracto's test page differently, so its screenshots can't match the team's. Nothing was captured.\nExpected ${expected}, found ${found}.`
      )
    }
  } finally {
    await page.close()
  }
}
