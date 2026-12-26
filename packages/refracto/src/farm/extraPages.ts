/** How many of a machine's latest stories decide. */
const LATEST = 8

/**
 * Decides when the pages beyond the usual ones take part. A story with a new look is captured twice, and the second time
 * waits for changes that come late. Meanwhile the processors have little to do. In a project's first run, or when a new
 * font changes everything, that goes for almost all stories. More pages then share the waiting.
 */
export function createExtraPages({ most, usual }: { usual: number; most: number }) {
  const latest: boolean[] = []
  let isAlways = false
  let isOver = false
  let change = Promise.withResolvers<void>()

  function count(): number {
    const waiting = latest.filter(Boolean).length

    return isAlways || (latest.length >= usual && waiting * 2 > latest.length) ? most : usual
  }

  function tellPages() {
    change.resolve()
    change = Promise.withResolvers()
  }

  return {
    /** How many pages take part now. */
    count,
    /** Notes whether a story is captured twice. */
    note(this: void, isTwice: boolean) {
      latest.push(isTwice)
      latest.splice(0, latest.length - LATEST)
      tellPages()
    },
    /** From now on, all pages take part, whatever the stories are. */
    addForGood(this: void) {
      isAlways = true
      tellPages()
    },
    /** Nothing is left to do, so no page has to wait for its turn any more. */
    end(this: void) {
      isOver = true
      tellPages()
    },
    /** Waits until a page can take part. Returns false when the work is done before that. The first page is 0. */
    async isWanted(this: void, page: number): Promise<boolean> {
      while (page >= count() && !isOver) {
        await change.promise
      }

      return page < count()
    }
  }
}
