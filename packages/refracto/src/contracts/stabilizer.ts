/**
 * Takes away one reason why a story could look different from one picture to the next. It only needs the moments that it
 * has something to do in.
 *
 * Refracto sends each function to the browser as text. It can't use anything from outside its own body, except types. To
 * remember something from one moment to the next, it can keep it in `globalThis`, which every story starts without.
 *
 * All but `beforePage` can run several times for one picture.
 */
export interface Stabilizer {
  /** Before any of the page's own scripts. This also runs in every iframe of the story. */
  beforePage?(): void
  /**
   * Once the story and its play function have finished, and again until the page has stopped changing. Refracto waits for
   * what it returns, so this is the place to wait for something that loads. Every change to the page takes another round.
   */
  whenFinished?(): Promise<void> | void
  /** Right before the picture. Change the page before the first `await`, or it counts as a change of the story's own. */
  beforePicture?(): Promise<void> | void
  /** Once the page is drawn. Returns false if the story undid what this holds in place. Then Refracto draws it again. */
  isStill?(): boolean
  /** When the story changed while it was drawn. Refracto waits for it again, so this takes back what `beforePicture` did. */
  whenChanged?(): void
  /** Before the accessibility check, which should see the page the way the story made it. */
  beforeAccessibilityCheck?(): Promise<void> | void
}

/** By name: a project's own stabilizers, and `false` for each built-in one that it turns off. */
export type StabilizerSettings = Readonly<Record<string, Stabilizer | false>>
