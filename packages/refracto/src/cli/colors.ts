import picocolors from "picocolors"

const { CI, FORCE_COLOR } = process.env

/**
 * Colors for what goes to standard output. On Windows, picocolors also adds them when the output goes to a file or to
 * another program. Logs in CI aren't a terminal either, but they show colors.
 */
export const colors = picocolors.createColors(
  picocolors.isColorSupported && Boolean(process.stdout.isTTY || CI || FORCE_COLOR)
)
