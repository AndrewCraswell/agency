import { parse, type AnyNode, type Expression, type ObjectExpression } from "acorn"
import { hashBytes } from "../../hash.ts"

// Values whose creation cannot run code. In particular a spread, a computed key or a call can affect another story.
function isPassive(value: Expression): boolean {
  if (value.type === "Literal" || value.type === "ArrowFunctionExpression" || value.type === "FunctionExpression") {
    return true
  }

  if (value.type === "TemplateLiteral") {
    return value.expressions.length === 0
  }

  if (value.type === "ArrayExpression") {
    return value.elements.every((item) => item === null || (item.type !== "SpreadElement" && isPassive(item)))
  }

  return (
    value.type === "ObjectExpression" &&
    value.properties.every(
      (property) =>
        property.type === "Property" && property.kind === "init" && !property.computed && isPassive(property.value)
    )
  )
}

function isNode(value: unknown): value is AnyNode {
  return value instanceof Object && "type" in value && "start" in value && "end" in value
}

function visitChildren(node: AnyNode, visit: (node: AnyNode) => void) {
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isNode(item)) {
          visit(item)
        }
      }
    } else if (isNode(value)) {
      visit(value)
    }
  }
}

/** Only literal paths can be followed by the finished file reader. Ignore examples in strings and import.meta URLs. */
export function hasIndirectImport(code: string): boolean {
  if (!/\bimport\s*[(/]|\b(?:import|from)\s*["'][^"'\n]*[\\%]/.test(code)) {
    return false
  }

  let indirect = false

  const visit = (node: AnyNode) => {
    if (indirect) {
      return
    }

    if (
      node.type === "ImportExpression" ||
      node.type === "ImportDeclaration" ||
      node.type === "ExportNamedDeclaration" ||
      node.type === "ExportAllDeclaration"
    ) {
      const { source } = node

      if (source) {
        const literal = source.type === "Literal" || (source.type === "TemplateLiteral" && !source.expressions.length)
        indirect = !literal || /[\\%]/.test(code.slice(source.start, source.end))

        return
      }
    }

    visitChildren(node, visit)
  }

  try {
    visit(parse(code, { ecmaVersion: "latest", sourceType: "module" }))

    return indirect
  } catch {
    return true
  }
}

/** Split only independent, named story objects. The rest of the compiled module counts for every export. */
export function storyExports(code: string, names: ReadonlySet<string>, normalize: (text: string) => string) {
  try {
    const program = parse(code, { ecmaVersion: "latest", sourceType: "module" })
    const exports = new Map<string, string>()
    const declarations = new Map<string, ObjectExpression | null>()
    const assignments = new Map<string, ObjectExpression>()
    const references = new Map<string, number>()

    for (const node of program.body) {
      if (node.type !== "ExportNamedDeclaration" && node.type !== "VariableDeclaration") {
        continue
      }

      if (node.type === "ExportNamedDeclaration") {
        if (node.source) {
          return null
        }

        for (const { local, exported } of node.specifiers) {
          if (local.type !== "Identifier" || exported.type !== "Identifier") {
            return null
          }

          exports.set(exported.name, local.name)
        }
      }

      const declaration = node.type === "VariableDeclaration" ? node : node.declaration

      if (declaration?.type !== "VariableDeclaration") {
        continue
      }

      for (const { id, init } of declaration.declarations) {
        if (id.type !== "Identifier") {
          continue
        }

        if (node.type === "ExportNamedDeclaration") {
          exports.set(id.name, id.name)
        }

        if (!init || init.type === "ObjectExpression") {
          declarations.set(id.name, init ?? null)
        }
      }
    }

    // Count even references from nested functions and shadowed names. A false positive costs one whole-file capture.
    const visit = (node: AnyNode) => {
      if (node.type === "Identifier") {
        if (node.name === "eval") {
          throw new Error("Dynamic scope")
        }

        references.set(node.name, (references.get(node.name) ?? 0) + 1)

        return
      }

      if (node.type === "ExportSpecifier") {
        return
      }

      // Rolldown can hoist a declaration, then assign the object inside its module initializer.
      if (node.type === "ExpressionStatement") {
        const values = node.expression.type === "SequenceExpression" ? node.expression.expressions : [node.expression]

        for (const value of values) {
          if (
            value.type === "AssignmentExpression" &&
            value.operator === "=" &&
            value.left.type === "Identifier" &&
            value.right.type === "ObjectExpression"
          ) {
            assignments.set(value.left.name, value.right)
          }
        }
      }

      visitChildren(node, visit)
    }

    visit(program)
    const slots: { name: string; value: ObjectExpression }[] = []

    for (const name of names) {
      const local = exports.get(name)

      if (!local) {
        return null
      }

      const init = declarations.get(local)

      if (init === undefined) {
        continue
      }

      const value = init ?? assignments.get(local)
      const expected = init ? 1 : 2

      if (
        !value ||
        references.get(local) !== expected ||
        [...exports.values()].filter((x) => x === local).length > 1 ||
        !isPassive(value)
      ) {
        continue
      }

      slots.push({ name, value })
    }

    if (!slots.length) {
      return null
    }

    const fragments: string[] = []
    const hashes = new Map<string, string>()
    let at = 0

    for (const { name, value } of slots.sort((a, b) => a.value.start - b.value.start)) {
      fragments.push(normalize(code.slice(at, value.start)), name)
      hashes.set(name, hashBytes(code.slice(value.start, value.end)))
      at = value.end
    }

    fragments.push(normalize(code.slice(at)))

    return { shared: hashBytes(JSON.stringify(fragments)), hashes }
  } catch {
    // Unknown syntax or dynamic scope. Keep the complete module fingerprint.
    return null
  }
}
