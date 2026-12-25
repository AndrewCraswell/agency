import { jurisdictionId, legislativeSessionId } from "@repo/legislation-core/domain/identifiers"
import { z } from "zod"

/** Resolve only explicit, internally consistent Open States selectors, never mentions in agenda prose. */
export function scraperEventBillReferences<Input>(
  input: Input,
  scope: { state: string; session: string; identifier: RegExp }
) {
  const entities = z.array(z.unknown()).safeParse(input)

  if (!entities.success) {
    return { references: [], complete: false }
  }

  let complete = true

  const references = entities.data.flatMap((entity) => {
    const kind = z.object({ entity_type: z.string() }).safeParse(entity)

    if (kind.success && kind.data.entity_type !== "bill") {
      return []
    }

    const reference = z
      .object({ entity_type: z.literal("bill"), bill_id: z.string(), name: z.string() })
      .safeParse(entity)

    if (!reference.success || !reference.data.bill_id.startsWith("~")) {
      complete = false

      return []
    }

    let selector: unknown

    try {
      selector = JSON.parse(reference.data.bill_id.slice(1))
    } catch {
      complete = false

      return []
    }

    const explicit = z.strictObject({ identifier: z.string().regex(scope.identifier) }).safeParse(selector)

    if (!explicit.success || explicit.data.identifier !== reference.data.name) {
      complete = false

      return []
    }

    return [
      {
        identifier: explicit.data.identifier,
        jurisdictionId: jurisdictionId(scope.state),
        sessionId: legislativeSessionId(scope.state, scope.session)
      }
    ]
  })

  return { references, complete }
}
