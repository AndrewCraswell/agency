import { isDeepStrictEqual } from "node:util"
import type { JsonValue } from "@repo/legislation-core/input"
import { digest } from "@repo/legislation-core/legal-text/contracts"
import { isLegalSearchDatabaseName } from "@repo/legislation-core/legal-text/search-database-role"
import type pg from "pg"
import invariant from "tiny-invariant"
import { z } from "zod"
import { requireLegalPreparationRights } from "./passage-preparation.js"
import { preparationDispatchSchema, registerLegalPreparationDispatch } from "./preparation-dispatch.js"

const manifestAdmissionSchema = z.strictObject({
  contract: z.literal("legal-passage-manifest-admission"),
  catalogHash: z.string().regex(/^[a-f0-9]{64}$/),
  model: z.enum(["openai/text-embedding-3-small", "voyageai/voyage-4"]),
  tokenizerId: z.string().min(1),
  scopeKind: z.enum(["edition", "publication"]),
  partitions: z
    .array(z.strictObject({ ownerId: z.uuid(), versions: z.int().positive(), passages: z.int().nonnegative() }))
    .min(1)
    .max(1000)
})

const preparationPlanObjectSchema = preparationDispatchSchema.omit({ scope: true }).extend({
  source: z.enum(["ecfr", "govinfo-cfr", "govinfo-fr"]),
  publishedBefore: z.iso.datetime({ offset: true }),
  pendingOnly: z.boolean().default(false),
  manifestAdmission: manifestAdmissionSchema
})

type PreparationPlanConstraint = Pick<
  z.output<typeof preparationPlanObjectSchema>,
  "source" | "model" | "manifestAdmission"
>

function validatePreparationPlan(value: PreparationPlanConstraint, context: z.RefinementCtx) {
  const expectedKind = value.source === "govinfo-fr" ? "publication" : "edition"

  if (value.manifestAdmission.scopeKind !== expectedKind) {
    context.addIssue({ code: "custom", path: ["manifestAdmission", "scopeKind"], message: "Scope kind mismatch" })
  }

  if (value.manifestAdmission.model !== value.model) {
    context.addIssue({ code: "custom", path: ["manifestAdmission", "model"], message: "Model mismatch" })
  }

  const ids = value.manifestAdmission.partitions.map(({ ownerId }) => ownerId)

  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["manifestAdmission", "partitions"], message: "Duplicate owner" })
  }
}

export const preparationPlanSchema = preparationPlanObjectSchema.superRefine(validatePreparationPlan)

export const preparationAdmissionPlanSchema = preparationPlanObjectSchema
  .extend({ pendingOnly: z.literal(true) })
  .superRefine(validatePreparationPlan)

export const preparationPlanParametersSchema = preparationPlanObjectSchema
  .omit({ waveId: true })
  .superRefine(validatePreparationPlan)

/** One atomic page of source references and durable intent. Never submits remote work. */
export async function planLegalPreparationPage(pool: pg.Pool, value: JsonValue | undefined) {
  const input = preparationPlanSchema.parse(value)
  const { waveId, ...parameters } = input

  const request = {
    ...parameters,
    publishedBefore: new Date(parameters.publishedBefore).toISOString(),
    manifestAdmission: {
      ...parameters.manifestAdmission,
      partitions: [...parameters.manifestAdmission.partitions].sort((left, right) =>
        left.ownerId.localeCompare(right.ownerId)
      )
    }
  }

  const requestHash = digest(JSON.stringify(request))
  const kind = request.source === "govinfo-fr" ? "publication" : "edition"
  const client = await pool.connect()

  try {
    await client.query("BEGIN")
    await client.query("SET LOCAL lock_timeout='5s'")
    await client.query("SET LOCAL statement_timeout='15s'")
    invariant(
      !isLegalSearchDatabaseName((await client.query("SELECT current_database() AS name")).rows[0]?.name),
      "legal_preparation_wrong_database"
    )

    const registered = await client.query(
      `INSERT INTO legislation.legal_preparation_plans(wave_id,request_hash,parameters)
      SELECT $1,$2,$3::jsonb WHERE $4::timestamptz<=transaction_timestamp()
      ON CONFLICT(wave_id) DO UPDATE SET wave_id=EXCLUDED.wave_id
      WHERE legislation.legal_preparation_plans.request_hash=EXCLUDED.request_hash RETURNING wave_id`,
      [waveId, requestHash, JSON.stringify(request), request.publishedBefore]
    )

    invariant(registered.rows.length === 1, "legal_preparation_plan_changed_or_future_cutoff")

    const state = z
      .object({ after_id: z.uuid().nullable(), exhausted: z.boolean(), selected_count: z.int().nonnegative() })
      .parse(
        (
          await client.query(
            "SELECT after_id,exhausted,selected_count FROM legislation.legal_preparation_plans WHERE wave_id=$1 FOR UPDATE",
            [waveId]
          )
        ).rows[0]
      )

    const selectionSql = () => {
      if (kind === "publication") {
        if (request.pendingOnly) {
          return `SELECT o.id FROM legislation.regulatory_document_observations o
      JOIN legislation.regulatory_publication_batches b ON b.generation_id=o.generation_id
      JOIN legislation.regulatory_publication_outbox x
        ON x.observation_id=o.id AND x.operation='lexical' AND x.state='pending'
      WHERE o.source_id=$1 AND o.jurisdiction_id='jurisdiction:us' AND b.published_at<=$2::timestamptz
      AND x.retry_at<=transaction_timestamp()
      AND o.id>COALESCE($3::uuid,'00000000-0000-0000-0000-000000000000'::uuid)
      ORDER BY o.id LIMIT 11 FOR SHARE OF o,b,x`
        }

        return `SELECT o.id FROM legislation.regulatory_document_observations o
      JOIN legislation.regulatory_publication_batches b ON b.generation_id=o.generation_id
      WHERE o.source_id=$1 AND o.jurisdiction_id='jurisdiction:us' AND b.published_at<=$2::timestamptz
      AND o.id>COALESCE($3::uuid,'00000000-0000-0000-0000-000000000000'::uuid)
      ORDER BY o.id LIMIT 11 FOR SHARE OF o,b`
      }

      if (request.pendingOnly) {
        return `SELECT e.id FROM legislation.legal_editions e
      JOIN legislation.legal_derived_outbox x
        ON x.edition_id=e.id AND x.operation='lexical' AND x.state='pending'
      WHERE e.source_id=$1 AND e.jurisdiction_id='jurisdiction:us'
      AND e.published_at IS NOT NULL AND e.published_at<=$2::timestamptz
      AND x.retry_at<=transaction_timestamp()
      AND e.id>COALESCE($3::uuid,'00000000-0000-0000-0000-000000000000'::uuid)
      ORDER BY e.id LIMIT 11 FOR SHARE OF e,x`
      }

      return `SELECT id FROM legislation.legal_editions WHERE source_id=$1 AND jurisdiction_id='jurisdiction:us'
      AND published_at IS NOT NULL AND published_at<=$2::timestamptz
      AND id>COALESCE($3::uuid,'00000000-0000-0000-0000-000000000000'::uuid)
      ORDER BY id LIMIT 11 FOR SHARE`
    }

    const rows = state.exhausted
      ? []
      : z
          .array(z.object({ id: z.uuid() }))
          .parse((await client.query(selectionSql(), [request.source, request.publishedBefore, state.after_id])).rows)

    const expectedRows = request.manifestAdmission.partitions
      .slice(state.selected_count, state.selected_count + 11)
      .map(({ ownerId }) => ownerId)

    invariant(
      isDeepStrictEqual(
        rows.map(({ id }) => id),
        expectedRows
      ),
      "legal_preparation_manifest_inventory_changed"
    )
    const page = rows.slice(0, 10)

    // Validate the complete page before registering anything; revocation also rolls back the checkpoint.
    for (const row of page) {
      await requireLegalPreparationRights(client, { kind, id: row.id })
    }

    const dispatches = []

    for (const row of page) {
      dispatches.push(
        await registerLegalPreparationDispatch(client, {
          waveId,
          scope: { kind, id: row.id },
          model: request.model,
          limit: request.limit,
          retryBlocked: request.retryBlocked
        })
      )
    }

    const afterId = page.at(-1)?.id ?? state.after_id
    const exhausted = rows.length <= 10
    const selectedCount = state.selected_count + page.length
    invariant(
      exhausted
        ? selectedCount === request.manifestAdmission.partitions.length
        : selectedCount < request.manifestAdmission.partitions.length,
      "legal_preparation_manifest_inventory_changed"
    )
    await client.query(
      `UPDATE legislation.legal_preparation_plans SET after_id=$2,exhausted=$3,selected_count=$4
      WHERE wave_id=$1`,
      [waveId, afterId, exhausted, selectedCount]
    )
    await client.query("COMMIT")

    return {
      waveId,
      planned: page.length,
      selectedCount,
      afterId,
      exhausted,
      dispatchIds: dispatches.map((item) => item.id),
      submitted: false as const
    }
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}
