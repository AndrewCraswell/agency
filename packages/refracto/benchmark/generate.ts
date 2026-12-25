import { mkdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"

const STORIES_PER_FILE = 10

/** Writes a Storybook project with a mix of components: tables, forms, cards, and charts. */
export async function generateStorybook(directory: string, storyCount: number): Promise<void> {
  await rm(directory, { recursive: true, force: true })
  await mkdir(path.join(directory, ".storybook"), { recursive: true })
  await mkdir(path.join(directory, "stories"), { recursive: true })

  await Promise.all([
    writeFile(
      path.join(directory, "package.json"),
      `{ "name": "refracto-benchmark", "private": true, "type": "module" }\n`
    ),
    writeFile(
      path.join(directory, ".storybook", "main.ts"),
      `export default { framework: "@storybook/react-vite", stories: ["../stories/*.stories.tsx"] }\n`
    ),
    writeFile(path.join(directory, "stories", "components.tsx"), COMPONENTS),
    ...Array.from({ length: Math.ceil(storyCount / STORIES_PER_FILE) }, (_, file) =>
      writeFile(
        path.join(directory, "stories", `group${file}.stories.tsx`),
        storyFile(file, Math.min(STORIES_PER_FILE, storyCount - file * STORIES_PER_FILE))
      )
    )
  ])
}

function storyFile(file: number, count: number): string {
  const kinds = ["Table", "Form", "Card", "Chart"]
  const kind = kinds[file % kinds.length]

  const stories = Array.from({ length: count }, (_, index) => {
    const hasPlay = kind === "Form" && index % 3 === 0

    const play = hasPlay
      ? `, play: async ({ canvas, userEvent }) => { await userEvent.type(canvas.getByLabelText("Name"), "Ada ${index}") }`
      : ""

    return `export const Example${index} = { args: { seed: ${file * STORIES_PER_FILE + index} }${play} }`
  })

  return [
    `import { ${kind} } from "./components"`,
    `export default { title: "Group ${file}/${kind}", component: ${kind} }`,
    ...stories,
    ""
  ].join("\n")
}

const COMPONENTS = `
const words = "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima".split(" ")
const pick = (seed: number) => words[seed % words.length]
const page = { font: "14px/1.5 system-ui, sans-serif", color: "#222", padding: 24 }

export function Table({ seed }: { seed: number }) {
  const rows = Array.from({ length: 12 + (seed % 20) }, (_, row) => row)
  return (
    <main style={page}>
      <h1>Orders for {pick(seed)}</h1>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead><tr>{["Name", "Status", "Owner", "Total"].map((name) => <th key={name} align="left">{name}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row} style={{ borderTop: "1px solid #ddd", background: row % 2 ? "#f7f7f9" : "#fff" }}>
              <td>{pick(seed + row)} {row}</td><td>{row % 3 ? "Shipped" : "Waiting"}</td>
              <td>{pick(seed * 3 + row)}</td><td>{((seed + 1) * (row + 3) * 7.25).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Updated {new Date().toLocaleString()}</p>
    </main>
  )
}

export function Form({ seed }: { seed: number }) {
  return (
    <main style={{ ...page, display: "grid", gap: 12, maxWidth: 480 }}>
      <h1>Edit {pick(seed)}</h1>
      <label htmlFor="name">Name</label><input id="name" />
      <label htmlFor="notes">Notes</label><textarea id="notes" rows={4 + (seed % 4)} defaultValue={pick(seed + 4)} />
      <label><input type="checkbox" defaultChecked={seed % 2 === 0} /> Send updates</label>
      <label htmlFor="plan">Plan</label>
      <select id="plan" defaultValue={pick(seed)}>{words.map((word) => <option key={word}>{word}</option>)}</select>
      <button style={{ background: "#2457d6", color: "#fff", border: 0, borderRadius: 8, padding: 10 }}>Save {pick(seed)}</button>
    </main>
  )
}

export function Card({ seed }: { seed: number }) {
  const cards = Array.from({ length: 6 }, (_, index) => seed + index)
  return (
    <main style={{ ...page, display: "grid", gap: 16, gridTemplateColumns: "repeat(3, 1fr)" }}>
      <style>{"@keyframes appear { from { opacity: 0; transform: translateY(20px) } }"}</style>
      {cards.map((card) => (
        <article key={card} style={{ animation: "appear 400ms", borderRadius: 12, boxShadow: "0 4px 16px rgb(0 0 0 / 15%)", padding: 16 }}>
          <div style={{ height: 90, borderRadius: 8, background: \`linear-gradient(135deg, hsl(\${card * 37} 70% 60%), hsl(\${card * 91} 70% 45%))\` }} />
          <h2>{pick(card)} {card}</h2><p>{words.slice(card % 5, 5 + (card % 5)).join(" ")}</p>
          <small style={{ color: "#aaa" }}>Added by {pick(card + 2)}</small>
        </article>
      ))}
    </main>
  )
}

export function Chart({ seed }: { seed: number }) {
  const bars = Array.from({ length: 24 }, (_, index) => 20 + ((seed * 31 + index * 47) % 160))
  return (
    <main style={page}>
      <h1>Sales in {pick(seed)}</h1>
      <svg viewBox="0 0 720 220" width="720" role="img" aria-label={\`Sales in \${pick(seed)}\`}>
        {bars.map((height, index) => <rect key={index} x={index * 30} y={200 - height} width="22" height={height} rx="4" fill={\`hsl(\${210 + index * 2} 70% 50%)\`} />)}
        <polyline fill="none" stroke="#d6336c" strokeWidth="3" points={bars.map((height, index) => \`\${index * 30 + 11},\${190 - height}\`).join(" ")} />
      </svg>
    </main>
  )
}
`
