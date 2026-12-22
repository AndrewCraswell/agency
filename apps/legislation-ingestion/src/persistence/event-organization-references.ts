import type { JsonFields } from "@repo/legislation-core/input"
import type { EventSnapshot } from "./events.js"

export function resolveEventOrganizationReferences(
  snapshots: readonly EventSnapshot[],
  candidates: readonly { id: string; jurisdictionId: string; upstreamIds: JsonFields }[]
) {
  return snapshots.map((snapshot) => {
    let resolved = true

    const referencedIds = (snapshot.organizationReferences ?? []).flatMap((references) => {
      const matches = [
        ...new Set(
          candidates.flatMap((candidate) =>
            candidate.jurisdictionId === snapshot.event.jurisdictionId &&
            references.some((reference) => Object.hasOwn(candidate.upstreamIds, reference))
              ? [candidate.id]
              : []
          )
        )
      ]

      if (matches.length !== 1) {
        resolved = false

        return []
      }

      return matches
    })

    return {
      ...snapshot,
      organizationIds: [...new Set([...(snapshot.organizationIds ?? []), ...referencedIds])],
      event: {
        ...snapshot.event,
        organizationRelationsComplete: snapshot.event.organizationRelationsComplete === true && resolved
      }
    }
  })
}
