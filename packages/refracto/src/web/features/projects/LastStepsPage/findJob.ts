const KEY = /^(\s+)(["']?)([\w-]+)\2\s*:\s*(.*)$/

interface Job {
  id: string
  indent: string
  /** What GitHub shows instead of the ID. */
  name: string | null
  isOurs: boolean
}

/**
 * Finds the job in a workflow file that sends its runs to a project, and what GitHub calls it. The address is what the
 * project's own ends with, such as `/projects/shop`.
 */
export function findJob(file: string, address: string): string | null {
  const job = readJobs(file, address).find(({ isOurs }) => isOurs)

  return job ? (job.name ?? job.id) : null
}

export function listJobIds(file: string): string[] {
  return readJobs(file, "").map(({ id }) => id)
}

function readJobs(file: string, address: string): Job[] {
  const jobs: Job[] = []
  let isInJobs = false
  /** How far the settings of the current job are indented. */
  let inner: string | null = null

  for (const line of file.split(/\r?\n/)) {
    if (/^[^\s#]/.test(line)) {
      isInJobs = line.startsWith("jobs:")
    }

    const [, indent = "", , key = "", text = ""] = (isInJobs && KEY.exec(line)) || []
    const job = jobs.at(-1)

    if (!key) {
      continue
    }

    if (!job || indent === job.indent) {
      jobs.push({ id: key, indent, name: null, isOurs: false })
      inner = null

      continue
    }

    inner ??= indent
    const value = readValue(text)

    if (key === "name" && indent === inner) {
      job.name = value
    }

    if (key === "dashboard" && address !== "" && value.replace(/\/$/, "").endsWith(address)) {
      job.isOurs = true
    }
  }

  return jobs
}

/** Without quotes, and without a comment after it. */
function readValue(text: string): string {
  const single = /^'((?:[^']|'')*)'/.exec(text)?.[1]?.replaceAll("''", "'")

  return single ?? /^"([^"]*)"/.exec(text)?.[1] ?? text.replace(/\s+#.*$/, "").trim()
}
