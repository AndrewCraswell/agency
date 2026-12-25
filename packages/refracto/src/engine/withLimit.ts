/** Gives up on a page that is stuck, for example in an endless loop. Such a page can't run its own timeout. */
export async function withLimit<T>(answer: Promise<T>, limitMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined

  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("The story's page stopped responding.")), limitMs)
  })

  try {
    return await Promise.race([answer, limit])
  } finally {
    clearTimeout(timer)
  }
}
