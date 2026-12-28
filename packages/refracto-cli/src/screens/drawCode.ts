/** Each letter that a code can have, and the hyphen. The rows of pixels follow each other, from top to bottom. */
const LETTERS = new Map([
  ["B", "####. #...# #...# ####. #...# #...# ####."],
  ["C", ".###. #...# #.... #.... #.... #...# .###."],
  ["D", "####. #...# #...# #...# #...# #...# ####."],
  ["F", "##### #.... #.... ####. #.... #.... #...."],
  ["G", ".###. #...# #.... #.### #...# #...# .###."],
  ["H", "#...# #...# #...# ##### #...# #...# #...#"],
  ["J", "..### ...#. ...#. ...#. ...#. #..#. .##.."],
  ["K", "#...# #..#. #.#.. ##... #.#.. #..#. #...#"],
  ["L", "#.... #.... #.... #.... #.... #.... #####"],
  ["M", "#...# ##.## #.#.# #...# #...# #...# #...#"],
  ["N", "#...# ##..# #.#.# #..## #...# #...# #...#"],
  ["P", "####. #...# #...# ####. #.... #.... #...."],
  ["Q", ".###. #...# #...# #...# #.#.# #..#. .##.#"],
  ["R", "####. #...# #...# ####. #.#.. #..#. #...#"],
  ["S", ".#### #.... #.... .###. ....# ....# ####."],
  ["T", "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#.."],
  ["V", "#...# #...# #...# #...# #...# .#.#. ..#.."],
  ["W", "#...# #...# #...# #...# #.#.# ##.## #...#"],
  ["X", "#...# #...# .#.#. ..#.. .#.#. #...# #...#"],
  ["Z", "##### ....# ...#. ..#.. .#... #.... #####"],
  ["-", "... ... ... ### ... ... ..."]
])

const GAP = "  "

/** A character is twice as high as it's wide, so each holds two pixels, one above the other. */
const PAIRS = new Map([
  ["..", " "],
  ["#.", "▀"],
  [".#", "▄"],
  ["##", "█"]
])

/** Draws a code such as `WDJB-MJHT` in letters that people can read from a few steps away. */
export function drawCode(code: string): string[] {
  const letters = Array.from(code, (letter) => (LETTERS.get(letter) ?? "").split(" "))
  const rows = letters[0]?.length ?? 0

  return Array.from({ length: Math.ceil(rows / 2) }, (_line, line) =>
    letters
      .map((pixels) => {
        const upper = pixels[line * 2] ?? ""
        const lower = pixels[line * 2 + 1] ?? ""

        return Array.from(upper, (pixel, column) => PAIRS.get(`${pixel}${lower[column] ?? "."}`) ?? " ").join("")
      })
      .join(GAP)
      .trimEnd()
  )
}
