import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"
import invariant from "tiny-invariant"
import { z } from "zod"
import { isSupportedFrMetadataType } from "../../src/ingestion/regulations/fr-metadata-contract.js"
import { replayFrMetadata } from "../../src/ingestion/regulations/fr-metadata.js"
import { acquireFrPdfs, frPdfAcquisitionCheckpointSchema } from "../../src/ingestion/regulations/fr-pdf.js"

const { values } = parseArgs({
  options: {
    metadataRoot: { type: "string" },
    directory: { type: "string" },
    reports: { type: "string" },
    output: { type: "string" },
    start: { type: "string" },
    end: { type: "string" },
    attempts: { type: "string", default: "3" },
    apply: { type: "boolean", default: false }
  }
})

const path = (value: string | undefined) => resolve(z.string().min(1).parse(value))
const metadataRoot = path(values.metadataRoot)
const directory = path(values.directory)
const reportsDirectory = path(values.reports)
const output = path(values.output)
const start = z.iso.date().optional().parse(values.start)
const end = z.iso.date().optional().parse(values.end)

invariant(start === undefined || end === undefined || start <= end, "fr_pdf_backfill_invalid_range")

const attempts = z.coerce.number().int().min(1).max(5).parse(values.attempts)
const startMonth = start?.slice(0, 7)
const endMonth = end?.slice(0, 7)

const manifestInventory: Array<{
  path: string
  id: string
  units: Array<{ date: string; expected: number }>
}> = []

const plannedDates: string[] = []

for (const item of (await readdir(metadataRoot, { withFileTypes: true })).sort((a, b) =>
  a.name.localeCompare(b.name)
)) {
  if (!item.isDirectory() || !/^fr-metadata-\d{4}-\d{2}$/.test(item.name)) {
    continue
  }

  const month = item.name.slice("fr-metadata-".length)

  if ((startMonth !== undefined && month < startMonth) || (endMonth !== undefined && month > endMonth)) {
    continue
  }

  const manifestPath = join(metadataRoot, item.name, "manifest.json")
  const manifest = await replayFrMetadata(JSON.parse(await readFile(manifestPath, "utf8")))

  const units = [
    ...new Set(
      manifest.records
        .filter((record) => isSupportedFrMetadataType(record.type))
        .map((record) => record.publication_date)
    )
  ]
    .sort()
    .filter((date) => (start === undefined || date >= start) && (end === undefined || date <= end))
    .map((date) => ({
      date,
      expected: manifest.records.filter(
        (record) => record.publication_date === date && isSupportedFrMetadataType(record.type)
      ).length
    }))

  plannedDates.push(...units.map(({ date }) => date))
  manifestInventory.push({ path: manifestPath, id: manifest.id, units })
}

invariant(manifestInventory.length > 0, "fr_pdf_backfill_metadata_missing")

invariant(plannedDates.length > 0, "fr_pdf_backfill_range_empty")

invariant(new Set(plannedDates).size === plannedDates.length, "fr_pdf_backfill_duplicate_date")

invariant(
  plannedDates.every((date, index) => index === 0 || plannedDates[index - 1]! < date),
  "fr_pdf_backfill_date_order_invalid"
)

await mkdir(reportsDirectory, { recursive: true })

let checkpointedDates = 0
let acquiredDates = 0
let supportedPublications = 0
let acquiredPublications = 0

for (const inventory of manifestInventory) {
  const manifest = await replayFrMetadata(JSON.parse(await readFile(inventory.path, "utf8")))
  invariant(manifest.id === inventory.id, "fr_pdf_backfill_manifest_changed_after_preflight")

  for (const unit of inventory.units) {
    supportedPublications += unit.expected
    const checkpointPath = join(reportsDirectory, `${unit.date}.json`)
    let checkpoint: z.infer<typeof frPdfAcquisitionCheckpointSchema> | undefined

    try {
      checkpoint = frPdfAcquisitionCheckpointSchema.parse(JSON.parse(await readFile(checkpointPath, "utf8")))
      invariant(
        checkpoint.metadataManifestId === manifest.id &&
          checkpoint.date === unit.date &&
          checkpoint.expected === unit.expected &&
          checkpoint.results.length === unit.expected,
        "fr_pdf_backfill_checkpoint_mismatch"
      )
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
        throw error
      }
    }

    if (checkpoint !== undefined) {
      checkpointedDates++
      acquiredPublications += checkpoint.results.length
      process.stdout.write(
        `${JSON.stringify({ date: unit.date, status: "checkpointed", completed: checkpointedDates + acquiredDates, total: plannedDates.length })}\n`
      )
      continue
    }

    invariant(values.apply, `fr_pdf_backfill_checkpoint_missing:${unit.date}`)
    let report

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      report = await acquireFrPdfs({
        metadataManifestId: manifest.id,
        records: manifest.records,
        date: unit.date,
        directory,
        limit: 10_000
      })

      if (report.acquisitionComplete) {
        break
      }

      process.stdout.write(
        `${JSON.stringify({ date: unit.date, status: "retrying", attempt, failures: report.results.filter((item) => item.status === "failed").length })}\n`
      )
    }

    if (report?.acquisitionComplete !== true) {
      const failures = report?.results.filter((item) => item.status === "failed") ?? []

      const failedPath = join(
        reportsDirectory,
        `${unit.date}.failed-${new Date().toISOString().replaceAll(":", "-")}.json`
      )

      await writeFile(failedPath, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx", flush: true })
      process.stdout.write(`${JSON.stringify({ date: unit.date, status: "failed", failures, report: failedPath })}\n`)
      throw new Error(
        `fr_pdf_backfill_date_incomplete:${unit.date}:${failures.map((item) => item.documentNumber).join(",")}`
      )
    }

    const complete = frPdfAcquisitionCheckpointSchema.parse(report)
    invariant(
      complete.expected === unit.expected && complete.results.length === unit.expected,
      "fr_pdf_backfill_count_mismatch"
    )
    const temporary = `${checkpointPath}.${process.pid}.tmp`

    try {
      await writeFile(temporary, `${JSON.stringify(complete, null, 2)}\n`, { flag: "wx", flush: true })
      await rename(temporary, checkpointPath)
    } finally {
      await rm(temporary, { force: true })
    }

    acquiredDates++
    acquiredPublications += complete.results.length
    process.stdout.write(
      `${JSON.stringify({ date: unit.date, status: "acquired", publications: complete.results.length, completed: checkpointedDates + acquiredDates, total: plannedDates.length })}\n`
    )
  }
}

const summary = {
  contract: "fr-pdf-backfill-2026-09-18",
  observedAt: new Date().toISOString(),
  mode: values.apply ? "applied" : "checkpoint-audit",
  range: { start: plannedDates[0], end: plannedDates.at(-1) },
  metadataManifests: manifestInventory.length,
  publicationDates: plannedDates.length,
  checkpointedDates,
  acquiredDates,
  supportedPublications,
  acquiredPublications,
  acquisitionComplete: acquiredPublications === supportedPublications,
  structuralValidation: "pending",
  canonicalWrites: false,
  recurringIngestionEnabled: false
}

await writeFile(output, `${JSON.stringify(summary, null, 2)}\n`, { flag: "wx" })

process.stdout.write(`${JSON.stringify({ output, ...summary })}\n`)
