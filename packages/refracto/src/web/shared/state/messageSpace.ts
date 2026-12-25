import { create } from "zustand"

interface MessageSpace {
  /** How high the part of the page is that lies where short messages appear, in pixels. */
  taken: number
}

/** Lets a page keep something in the bottom left corner, with messages above it. */
export const useMessageSpace = create<MessageSpace>()(() => ({ taken: 0 }))
