import { runCommand } from "./cli/processes.ts"
import { contrast, createRun } from "./fixtures/results.ts"
import { newStory } from "./fixtures/runProject.ts"
import { localFiles } from "./adapters/localFiles.ts"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

const directory = process.argv[2]!
await mkdir(path.join(directory, ".refracto"), { recursive: true })
await writeFile(path.join(directory, "package.json"), `{ "name": "shop" }`)
const records = localFiles({ baselines: path.join(directory, ".refracto", "baselines"), runs: path.join(directory, ".refracto", "runs") })
const card = { ...newStory("card--default"), title: "Card", name: "Default", key: "card--default/desktop", mode: "desktop" }
const label = { ...contrast, rule: "label", help: "Form fields must have a label", helpUrl: "https://example.com/label", impact: "critical", elements: [{ ...contrast.elements[0]!, target: "input" }] }
const dark = { ...card, key: "card--default/dark", mode: "dark", outcome: { ...card.outcome, accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...contrast, isNew: true }, { ...label, isNew: true }] } } } as typeof card
await records.saveRun(createRun([card, dark, { ...newStory("icon--small"), title: "Icon", name: "Small" }]))
await runCommand("git", ["init", "--initial-branch=main"], directory)
