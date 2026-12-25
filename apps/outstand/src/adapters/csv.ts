export function csv(lines: string[][]) {
  return lines
    .map((line) => line.map((s) => '"' + (/^[\s=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"').join(","))
    .join("\r\n")
}
