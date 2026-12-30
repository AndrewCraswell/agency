/**
 * Makes a text smaller before it travels, or is saved. The stories of a project are so alike that theirs get ten times
 * smaller. Then a slow connection doesn't hold up a fast farm.
 */
export async function compressText(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))

  return new Response(stream).bytes()
}

export async function decompressText(content: Blob): Promise<string> {
  return new Response(content.stream().pipeThrough(new DecompressionStream("gzip"))).text()
}
