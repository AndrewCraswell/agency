import { PNG } from "pngjs"

/** Two full-size inputs for tests that export an on-demand difference. */
export function testPng(name: string) {
  const picture = new PNG({ width: 10, height: 10 })
  picture.data.fill(255)

  if (name === "after") {
    for (let offset = 0; offset < 20; offset += 4) {
      picture.data.fill(0, offset, offset + 3)
    }
  }

  return PNG.sync.write(picture)
}
