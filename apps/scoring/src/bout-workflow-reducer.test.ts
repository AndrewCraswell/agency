import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vite-plus/test"
import {
  BOUT_WORKFLOW_COMMAND_ID_CAPACITY,
  COMPETITION_FORMAT_REGISTRY,
  createBoutWorkflowReducerState,
  assertFreshBoutInput,
  createFreshBoutWorkflowSnapshot,
  parseScoringCoreBoutResetResult,
  parseScoringCoreWorkflowResult,
  reduceBoutWorkflow,
  type BoutWorkflowReducerState
} from "./bout-workflow-reducer.js"
import type { JsonFields } from "./input.js"
import { isBoutStateEvent, parseRemoteCommand, type ControllerAuthority, type RemoteCommand } from "./remote-control.js"

const authority: ControllerAuthority = {
  authorityRevision: 4,
  controllerId: "console-supervisor",
  kind: "local-application",
  permission: "supervisor"
}

function state(): BoutWorkflowReducerState {
  return createBoutWorkflowReducerState(
    createFreshBoutWorkflowSnapshot({
      apparatusId: "apparatus-01",
      authority,
      boutId: "bout-01",
      clockDurationCentiseconds: 18_000,
      initialCompetition: { kind: "match", value: 1 },
      sourceCommandIdentity: {
        apparatusId: "apparatus-01",
        commandId: "boot-01",
        controllerId: "console-supervisor",
        counter: 0,
        remoteId: null
      },
      timingConfigurationRevision: "timing-01",
      weapon: "foil"
    })
  )
}

function entropyReceipt(bit: 0 | 1, sampleId: string) {
  return { bit, ownerId: "priority-entropy-owner", ownerRevision: "priority-entropy-1", sampleId }
}

function command(commandName: RemoteCommand["command"], commandId: string, payload: JsonFields = {}): RemoteCommand {
  let pressKind

  if (
    commandName === "bout.new" ||
    commandName === "clock.configure" ||
    commandName === "medical.start" ||
    commandName === "format.advance" ||
    commandName === "format.retreat" ||
    commandName === "sides.swap" ||
    commandName === "scoring.autoRearm.advance" ||
    commandName === "passivityPenalty.award.left" ||
    commandName === "passivityPenalty.award.right"
  ) {
    pressKind = "modified"
  } else if (commandName === "clock.loadOneMinute") {
    pressKind = "double"
  } else if (commandName === "overtime.toggle" || commandName === "device.sleep.request") {
    pressKind = "held"
  } else {
    pressKind = "direct"
  }

  return parseRemoteCommand({
    apparatusId: "apparatus-01",
    authority,
    command: commandName,
    commandId,
    counter: 10,
    payload,
    pressKind,
    remoteId: null,
    schemaVersion: 1
  })
}

function commandFrom(
  commandName: RemoteCommand["command"],
  commandId: string,
  commandAuthority: ControllerAuthority,
  payload: JsonFields = {}
): RemoteCommand {
  const current = command(commandName, commandId, payload)

  return parseRemoteCommand({
    ...current,
    authority: commandAuthority,
    remoteId: commandAuthority.kind === "paired-handheld" ? "paired-remote-01" : null
  })
}

describe("RC-05 bout workflow reducer", () => {
  it("binds the frozen competition authority to the canonical registry artifact bytes", () => {
    const artifact = readFileSync(new URL("../docs/competition-format-rules-registry.json", import.meta.url), "utf8")
    const parsed: unknown = JSON.parse(artifact)
    expect(createHash("sha256").update(artifact, "utf8").digest("hex")).toBe(
      COMPETITION_FORMAT_REGISTRY.authority.registryDigest.slice("sha256:".length)
    )
    expect(parsed).toEqual({
      formats: COMPETITION_FORMAT_REGISTRY.bounds,
      ownerId: COMPETITION_FORMAT_REGISTRY.authority.ownerId,
      registryId: COMPETITION_FORMAT_REGISTRY.authority.registryId,
      registryRevision: COMPETITION_FORMAT_REGISTRY.authority.registryRevision
    })
  })

  it("creates a complete fresh, stopped bout without implicit timer or score values", () => {
    const snapshot = state().snapshot
    expect(snapshot).toMatchObject({
      autoRearm: "manual",
      boutId: "bout-01",
      boutRevision: 0,
      clock: { configuredDurationCentiseconds: 18_000, remainingDurationCentiseconds: 18_000, status: "stopped" },
      competitionFormatAuthority: COMPETITION_FORMAT_REGISTRY.authority,
      eventRevision: 0,
      priority: null,
      priorityEntropyReceipt: null,
      sides: {
        left: { pCard: "none", redCardCount: 0, score: 0, yellowCard: false },
        right: { pCard: "none", redCardCount: 0, score: 0, yellowCard: false }
      }
    })
    expect(Object.isFrozen(snapshot)).toBe(true)
  })

  it("holds new bout unchanged until the scoring core accepts, then atomically creates its fresh successor", () => {
    const initial = state()

    const requested = reduceBoutWorkflow(initial, {
      command: command("bout.new", "new-bout-01"),
      nextBout: {
        boutId: "bout-02",
        clockDurationCentiseconds: 12_000,
        initialCompetition: { kind: "period", value: 1 },
        timingConfigurationRevision: "timing-02",
        weapon: "epee"
      },
      type: "command"
    })

    expect(requested).toMatchObject({ event: null, outcome: "pending" })
    expect(requested.state.snapshot).toEqual(initial.snapshot)

    const applied = reduceBoutWorkflow(requested.state, {
      authority: "stm32-scoring",
      requestId: "new-bout-01",
      result: "accepted",
      stm32RecordId: "stm32-reset-01",
      type: "stm32-bout-reset-result"
    })

    expect(applied).toMatchObject({
      event: {
        cause: "bout.reset.result",
        disposition: "accepted",
        eventRevision: 1,
        stm32RecordId: "stm32-reset-01"
      },
      outcome: "applied",
      state: {
        pendingNewBout: null,
        snapshot: {
          boutId: "bout-02",
          boutRevision: 1,
          clock: { configuredDurationCentiseconds: 12_000, remainingDurationCentiseconds: 12_000, status: "stopped" },
          competitionFormatAuthority: COMPETITION_FORMAT_REGISTRY.authority,
          eventRevision: 1,
          priorityEntropyReceipt: null,
          weapon: "epee"
        }
      }
    })
    expect(isBoutStateEvent(applied.event)).toBe(true)
  })

  it("rejects scoring-core reset refusal without changing the current snapshot", () => {
    const pending = reduceBoutWorkflow(state(), {
      command: command("bout.new", "new-bout-rejected"),
      nextBout: {
        boutId: "bout-next",
        clockDurationCentiseconds: 18_000,
        initialCompetition: { kind: "match", value: 1 },
        timingConfigurationRevision: "timing-01",
        weapon: "foil"
      },
      type: "command"
    })

    const refused = reduceBoutWorkflow(pending.state, {
      authority: "stm32-scoring",
      requestId: "new-bout-rejected",
      result: "rejected",
      stm32RecordId: null,
      type: "stm32-bout-reset-result"
    })

    expect(refused).toMatchObject({ event: { disposition: "rejected", rejectionReason: "stm32-rejection" } })
    expect(refused.state.snapshot).toEqual(pending.state.snapshot)
  })

  it("strictly loads a complete compatible snapshot and rewrites only its command correlation", () => {
    const current = state()

    const loaded = createFreshBoutWorkflowSnapshot({
      apparatusId: "apparatus-01",
      authority,
      boutId: "bout-from-snapshot",
      boutRevision: 2,
      clockDurationCentiseconds: 20_000,
      eventRevision: 8,
      initialCompetition: { kind: "period", value: 3 },
      sourceCommandIdentity: {
        apparatusId: "apparatus-01",
        commandId: "saved-state",
        controllerId: "console-supervisor",
        counter: 6,
        remoteId: null
      },
      timingConfigurationRevision: "timing-saved",
      weapon: "sabre"
    })

    const applied = reduceBoutWorkflow(current, {
      command: command("bout.snapshot.load", "load-01", { snapshot: loaded }),
      nextBout: null,
      type: "command"
    })

    expect(applied).toMatchObject({
      event: { cause: "bout.snapshot.load", disposition: "accepted", eventRevision: 8 },
      outcome: "applied",
      state: {
        snapshot: { boutId: "bout-from-snapshot", eventRevision: 8, sourceCommandIdentity: { commandId: "load-01" } }
      }
    })
    expect(isBoutStateEvent(applied.event)).toBe(true)
  })

  it("fails closed for snapshots without the frozen registry or a live entropy capability", () => {
    const current = state()

    const loaded = createFreshBoutWorkflowSnapshot({
      apparatusId: "apparatus-01",
      authority,
      boutId: "snapshot-provenance",
      boutRevision: 2,
      clockDurationCentiseconds: 18_000,
      eventRevision: 8,
      initialCompetition: { kind: "period", value: 2 },
      sourceCommandIdentity: {
        apparatusId: "apparatus-01",
        commandId: "saved-provenance",
        controllerId: "console-supervisor",
        counter: 6,
        remoteId: null
      },
      timingConfigurationRevision: "timing-saved",
      weapon: "sabre"
    })

    const attempt = (commandId: string, snapshot: JsonFields) =>
      reduceBoutWorkflow(current, {
        command: command("bout.snapshot.load", commandId, { snapshot }),
        nextBout: null,
        type: "command"
      })

    expect(
      attempt("load-unknown-registry", {
        ...loaded,
        competitionFormatAuthority: { ...loaded.competitionFormatAuthority, registryRevision: "unreviewed" }
      })
    ).toMatchObject({ event: { rejectionReason: "owner-unavailable" }, outcome: "rejected" })
    expect(
      attempt("load-out-of-bounds-format", { ...loaded, competition: { kind: "period", value: 4 } })
    ).toMatchObject({
      event: { rejectionReason: "out-of-bounds" },
      outcome: "rejected"
    })
    expect(
      attempt("load-live-entropy", {
        ...loaded,
        clock: { ...loaded.clock, mode: "overtime", remainingDurationCentiseconds: 6_000, status: "running" },
        priority: "left",
        priorityEntropyReceipt: entropyReceipt(0, "externally-supplied-priority")
      })
    ).toMatchObject({ event: { rejectionReason: "owner-unavailable" }, outcome: "rejected" })
  })

  it("rejects every public overtime-start request and denies caller-constructed live priority state", () => {
    const initial = state()

    const archivalOvertime = {
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, mode: "overtime", remainingDurationCentiseconds: 6_000, status: "running" },
      priority: "left",
      priorityEntropyReceipt: entropyReceipt(0, "loaded-priority")
    } as const

    expect(() => createBoutWorkflowReducerState(archivalOvertime)).toThrow(
      "Live priority entropy requires the unavailable trusted issuer"
    )
    expect(
      reduceBoutWorkflow(initial, {
        command: command("overtime.toggle", "overtime-untrusted"),
        nextBout: null,
        priorityEntropyReceipt: entropyReceipt(0, "forged-priority"),
        type: "command"
      })
    ).toMatchObject({ outcome: "ignored", reason: "malformed-action" })
    expect(
      reduceBoutWorkflow(initial, {
        command: command("overtime.toggle", "overtime-missing"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "owner-unavailable" }, outcome: "rejected" })
  })

  it("does not load an older authority revision or revive different ownership at the current revision", () => {
    const initial = state()

    const saved = createFreshBoutWorkflowSnapshot({
      apparatusId: "apparatus-01",
      authority: { ...authority, authorityRevision: 3 },
      boutId: "stale-authority-bout",
      boutRevision: 2,
      clockDurationCentiseconds: 18_000,
      eventRevision: 8,
      initialCompetition: { kind: "match", value: 1 },
      sourceCommandIdentity: {
        apparatusId: "apparatus-01",
        commandId: "saved-stale-authority",
        controllerId: "old-console",
        counter: 5,
        remoteId: null
      },
      timingConfigurationRevision: "timing-saved",
      weapon: "foil"
    })

    const older = reduceBoutWorkflow(initial, {
      command: command("bout.snapshot.load", "load-old-authority", { snapshot: saved }),
      nextBout: null,
      type: "command"
    })

    expect(older).toMatchObject({ event: { rejectionReason: "incompatible-snapshot-revision" } })
    expect(older.state.snapshot).toEqual(initial.snapshot)

    const revivedOwner = {
      ...saved,
      authority: { ...authority, authorityRevision: 4, controllerId: "retired-console" }
    }

    const sameRevision = reduceBoutWorkflow(initial, {
      command: command("bout.snapshot.load", "load-retired-owner", { snapshot: revivedOwner }),
      nextBout: null,
      type: "command"
    })

    expect(sameRevision).toMatchObject({ event: { rejectionReason: "incompatible-snapshot-revision" } })
    expect(sameRevision.state.snapshot).toEqual(initial.snapshot)
  })

  it("strictly parses scoring-core bout-reset results and fails closed for malformed or uncorrelated replies", () => {
    const pending = reduceBoutWorkflow(state(), {
      command: command("bout.new", "strict-reset"),
      nextBout: {
        boutId: "strict-next",
        clockDurationCentiseconds: 18_000,
        initialCompetition: { kind: "match", value: 1 },
        timingConfigurationRevision: "timing-01",
        weapon: "foil"
      },
      type: "command"
    })

    const valid = {
      authority: "stm32-scoring",
      requestId: "strict-reset",
      result: "accepted",
      stm32RecordId: "stm32-strict-reset",
      type: "stm32-bout-reset-result"
    }

    expect(parseScoringCoreBoutResetResult(valid)).toEqual(valid)

    const inherited = Object.create(valid)
    const accessor = { ...valid }
    Object.defineProperty(accessor, "result", {
      enumerable: true,
      get: () => {
        throw new Error("must not read")
      }
    })
    const nonEnumerable = { ...valid }
    Object.defineProperty(nonEnumerable, "result", { enumerable: false, value: "accepted" })

    const malformed = [
      null,
      { ...valid, authority: "application" },
      { ...valid, type: "scoring-reset-result" },
      { ...valid, result: "maybe" },
      { ...valid, requestId: "" },
      { ...valid, requestId: "r".repeat(97) },
      { ...valid, stm32RecordId: null },
      { ...valid, stm32RecordId: "r".repeat(97) },
      { ...valid, extra: true },
      { authority: "stm32-scoring", requestId: "strict-reset", result: "accepted", type: "stm32-bout-reset-result" },
      {
        authority: "stm32-scoring",
        requestId: "strict-reset",
        result: "rejected",
        stm32RecordId: "must-be-null",
        type: "stm32-bout-reset-result"
      },
      inherited,
      accessor,
      nonEnumerable
    ]

    for (const response of malformed) {
      expect(() => parseScoringCoreBoutResetResult(response)).toThrow(TypeError)
      const ignored = reduceBoutWorkflow(pending.state, response)
      expect(ignored).toMatchObject({ event: null, outcome: "ignored", reason: "malformed-action" })
      expect(ignored.state).toBe(pending.state)
    }

    const unknown = reduceBoutWorkflow(pending.state, { ...valid, requestId: "another-request" })
    expect(unknown).toMatchObject({ event: null, outcome: "ignored", reason: "unknown-scoring-core-request" })
    expect(unknown.state).toBe(pending.state)
  })

  it("is idempotent for a completed command and never alters state for rejected commands", () => {
    const initial = state()
    const unsupported = command("modifier.opt", "modifier-unsupported")
    const rejected = reduceBoutWorkflow(initial, { command: unsupported, nextBout: null, type: "command" })
    expect(rejected).toMatchObject({ event: { cause: "command.rejected", rejectionReason: "unsupported-command" } })
    expect(rejected.state.snapshot).toEqual(initial.snapshot)
    const duplicate = reduceBoutWorkflow(rejected.state, { command: unsupported, nextBout: null, type: "command" })
    expect(duplicate).toMatchObject({ event: rejected.event, outcome: "duplicate" })
    expect(duplicate.state).toBe(rejected.state)
  })

  it("does not turn a retransmitted pending new-bout command into a second request or a rejection", () => {
    const newBout = command("bout.new", "repeated-new-bout")

    const pending = reduceBoutWorkflow(state(), {
      command: newBout,
      nextBout: {
        boutId: "bout-next",
        clockDurationCentiseconds: 18_000,
        initialCompetition: { kind: "match", value: 1 },
        timingConfigurationRevision: "timing-01",
        weapon: "foil"
      },
      type: "command"
    })

    const duplicate = reduceBoutWorkflow(pending.state, { command: newBout, nextBout: null, type: "command" })
    expect(duplicate).toMatchObject({ event: null, outcome: "pending" })
    expect(duplicate.state).toBe(pending.state)
  })

  it("correlates manual and automatic rearm requests to scoring-core acceptance or rejection", () => {
    let current = state()
    const acceptedSettings = ["one-second", "three-seconds", "five-seconds", "manual"] as const

    for (const [index, expectedAutoRearm] of acceptedSettings.entries()) {
      const requested = reduceBoutWorkflow(current, {
        command: command("scoring.autoRearm.advance", `auto-rearm-${index}`),
        nextBout: null,
        type: "command"
      })

      expect(requested).toMatchObject({
        event: null,
        outcome: "pending",
        state: { pendingScoringCoreWorkflowAction: { operation: "scoring-rearm" } }
      })

      const accepted = reduceBoutWorkflow(requested.state, {
        authority: "stm32-scoring",
        operation: "scoring-rearm",
        requestId: `auto-rearm-${index}`,
        result: "accepted",
        stm32RecordId: `stm32-auto-rearm-${index}`,
        type: "stm32-workflow-result"
      })

      expect(accepted).toMatchObject({
        event: { cause: "scoring.rearm.result", stm32RecordId: `stm32-auto-rearm-${index}` },
        outcome: "applied",
        state: { pendingScoringCoreWorkflowAction: null, snapshot: { autoRearm: expectedAutoRearm } }
      })
      expect(isBoutStateEvent(accepted.event)).toBe(true)
      current = accepted.state
    }

    const manual = reduceBoutWorkflow(current, {
      command: command("scoring.rearm", "manual-rearm"),
      nextBout: null,
      type: "command"
    })

    const rejected = reduceBoutWorkflow(manual.state, {
      authority: "stm32-scoring",
      operation: "scoring-rearm",
      requestId: "manual-rearm",
      result: "rejected",
      stm32RecordId: null,
      type: "stm32-workflow-result"
    })

    expect(rejected).toMatchObject({ event: { rejectionReason: "stm32-rejection" }, outcome: "rejected" })
    expect(rejected.state.snapshot).toEqual(current.snapshot)
  })

  it("accepts only strict correlated weapon responses and records the next selected weapon", () => {
    const requested = reduceBoutWorkflow(state(), {
      command: command("weapon.showOrAdvance", "weapon-request"),
      nextBout: null,
      type: "command"
    })

    expect(requested).toMatchObject({
      outcome: "pending",
      state: { pendingScoringCoreWorkflowAction: { nextWeapon: "sabre", operation: "weapon-request" } }
    })

    const malformed = [
      {
        authority: "stm32-scoring",
        operation: "weapon-request",
        requestId: "weapon-request",
        result: "accepted",
        type: "stm32-workflow-result"
      },
      {
        authority: "stm32-scoring",
        operation: "unknown",
        requestId: "weapon-request",
        result: "accepted",
        stm32RecordId: "stm32-weapon",
        type: "stm32-workflow-result"
      },
      {
        authority: "stm32-scoring",
        operation: "weapon-request",
        requestId: "weapon-request",
        result: "rejected",
        stm32RecordId: "not-null",
        type: "stm32-workflow-result"
      }
    ]

    for (const response of malformed) {
      expect(() => parseScoringCoreWorkflowResult(response)).toThrow(TypeError)
      expect(reduceBoutWorkflow(requested.state, response)).toMatchObject({
        outcome: "ignored",
        reason: "malformed-action"
      })
    }

    expect(
      reduceBoutWorkflow(requested.state, {
        authority: "stm32-scoring",
        operation: "scoring-rearm",
        requestId: "weapon-request",
        result: "accepted",
        stm32RecordId: "wrong-operation",
        type: "stm32-workflow-result"
      })
    ).toMatchObject({ outcome: "ignored", reason: "unknown-scoring-core-request" })

    const accepted = reduceBoutWorkflow(requested.state, {
      authority: "stm32-scoring",
      operation: "weapon-request",
      requestId: "weapon-request",
      result: "accepted",
      stm32RecordId: "stm32-weapon",
      type: "stm32-workflow-result"
    })

    expect(accepted).toMatchObject({
      event: { cause: "weapon.request.result", stm32RecordId: "stm32-weapon" },
      outcome: "applied",
      state: { snapshot: { weapon: "sabre" } }
    })
    expect(isBoutStateEvent(accepted.event)).toBe(true)
  })

  it("swaps all side-owned values atomically and requests sleep only from safe idle", () => {
    const initial = createBoutWorkflowReducerState({
      ...state().snapshot,
      lastScoredSide: "left",
      sides: {
        left: { pCard: "red", redCardCount: 2, score: 4, yellowCard: true },
        right: { pCard: "yellow", redCardCount: 1, score: 7, yellowCard: false }
      }
    })

    const swapped = reduceBoutWorkflow(initial, {
      command: command("sides.swap", "swap-sides"),
      nextBout: null,
      type: "command"
    })

    expect(swapped).toMatchObject({
      event: { cause: "sides.swap" },
      outcome: "applied",
      state: {
        snapshot: {
          lastScoredSide: "right",
          sides: {
            left: { pCard: "yellow", redCardCount: 1, score: 7, yellowCard: false },
            right: { pCard: "red", redCardCount: 2, score: 4, yellowCard: true }
          }
        }
      }
    })

    const unsafe = createBoutWorkflowReducerState({
      ...swapped.state.snapshot,
      clock: { ...swapped.state.snapshot.clock, status: "running" }
    })

    expect(
      reduceBoutWorkflow(unsafe, {
        command: command("device.sleep.request", "unsafe-sleep"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "invalid-mode" }, outcome: "rejected" })

    const requested = reduceBoutWorkflow(swapped.state, {
      command: command("device.sleep.request", "safe-sleep"),
      nextBout: null,
      type: "command"
    })

    expect(requested).toMatchObject({
      outcome: "pending",
      state: { pendingScoringCoreWorkflowAction: { operation: "safe-idle-sleep" } }
    })

    const accepted = reduceBoutWorkflow(requested.state, {
      authority: "stm32-scoring",
      operation: "safe-idle-sleep",
      requestId: "safe-sleep",
      result: "accepted",
      stm32RecordId: "stm32-safe-sleep",
      type: "stm32-workflow-result"
    })

    expect(accepted).toMatchObject({
      event: { cause: "device.sleep.result", stm32RecordId: "stm32-safe-sleep" },
      outcome: "applied",
      state: { pendingScoringCoreWorkflowAction: null }
    })
  })

  it("applies symmetric score operations in bout and overtime, and rejects zero-floor or break-mode changes", () => {
    const initial = state()

    const incremented = reduceBoutWorkflow(initial, {
      command: command("score.increment.left", "score-plus-left"),
      nextBout: null,
      type: "command"
    })

    expect(incremented).toMatchObject({
      event: { cause: "score.increment", eventRevision: 1 },
      outcome: "applied",
      state: { snapshot: { lastScoredSide: "left", sides: { left: { score: 1 } } } }
    })
    expect(isBoutStateEvent(incremented.event)).toBe(true)

    const decremented = reduceBoutWorkflow(incremented.state, {
      command: command("score.decrement.left", "score-minus-left"),
      nextBout: null,
      type: "command"
    })

    expect(decremented).toMatchObject({
      event: { cause: "score.decrement", eventRevision: 2 },
      state: { snapshot: { sides: { left: { score: 0 } } } }
    })

    const atFloor = reduceBoutWorkflow(decremented.state, {
      command: command("score.decrement.left", "score-floor"),
      nextBout: null,
      type: "command"
    })

    expect(atFloor).toMatchObject({ event: { rejectionReason: "out-of-bounds" }, outcome: "rejected" })
    expect(atFloor.state.snapshot).toEqual(decremented.state.snapshot)

    const breakState = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, mode: "break", remainingDurationCentiseconds: 6_000 }
    })

    expect(
      reduceBoutWorkflow(breakState, {
        command: command("score.increment.right", "break-score"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "invalid-mode" } })

    const maximum = createBoutWorkflowReducerState({
      ...initial.snapshot,
      sides: {
        ...initial.snapshot.sides,
        right: { ...initial.snapshot.sides.right, score: Number.MAX_SAFE_INTEGER }
      }
    })

    const overflow = reduceBoutWorkflow(maximum, {
      command: command("score.increment.right", "score-overflow"),
      nextBout: null,
      type: "command"
    })

    expect(overflow).toMatchObject({ event: { rejectionReason: "out-of-bounds" }, outcome: "rejected" })
    expect(overflow.state.snapshot).toEqual(maximum.snapshot)
  })

  it("toggles the active clock and couples passivity only to an accepted bout-clock transition", () => {
    const initial = createBoutWorkflowReducerState({
      ...state().snapshot,
      passivity: { configuredDurationCentiseconds: 6_000, remainingDurationCentiseconds: 5_500, status: "stopped" }
    })

    const started = reduceBoutWorkflow(initial, {
      command: command("clock.toggle", "clock-start"),
      nextBout: null,
      type: "command"
    })

    expect(started).toMatchObject({
      event: { cause: "clock.start", eventRevision: 1 },
      state: { snapshot: { clock: { status: "running" }, passivity: { status: "running" } } }
    })

    const stopped = reduceBoutWorkflow(started.state, {
      command: command("clock.toggle", "clock-stop"),
      nextBout: null,
      type: "command"
    })

    expect(stopped).toMatchObject({
      event: { cause: "clock.stop", eventRevision: 2 },
      state: { snapshot: { clock: { status: "stopped" }, passivity: { status: "stopped" } } }
    })

    const breakState = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, mode: "break", remainingDurationCentiseconds: 6_000 }
    })

    expect(
      reduceBoutWorkflow(breakState, {
        command: command("clock.toggle", "break-start"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ state: { snapshot: { clock: { status: "running" }, passivity: { status: "stopped" } } } })

    const expired = createBoutWorkflowReducerState({
      ...state().snapshot,
      clock: { ...state().snapshot.clock, remainingDurationCentiseconds: 0 }
    })

    const zeroStart = reduceBoutWorkflow(expired, {
      command: command("clock.toggle", "expired-clock-start"),
      nextBout: null,
      type: "command"
    })

    expect(zeroStart).toMatchObject({ event: { rejectionReason: "out-of-bounds" }, outcome: "rejected" })
    expect(zeroStart.state.snapshot).toEqual(expired.snapshot)
  })

  it("loads and configures a stopped clock, including the one-minute double press and all running guards", () => {
    const initial = state()

    const configured = reduceBoutWorkflow(initial, {
      command: command("clock.configure", "configure-1-23", { minutes: 1, seconds: 23 }),
      nextBout: null,
      type: "command"
    })

    expect(configured).toMatchObject({
      event: { cause: "clock.set", eventRevision: 1 },
      state: {
        snapshot: {
          clock: { configuredDurationCentiseconds: 8_300, mode: "bout", remainingDurationCentiseconds: 8_300 }
        }
      }
    })

    const oneMinute = reduceBoutWorkflow(configured.state, {
      command: command("clock.loadOneMinute", "load-one-minute"),
      nextBout: null,
      type: "command"
    })

    expect(oneMinute).toMatchObject({
      state: { snapshot: { clock: { configuredDurationCentiseconds: 6_000, remainingDurationCentiseconds: 6_000 } } }
    })

    const restored = reduceBoutWorkflow(
      createBoutWorkflowReducerState({
        ...initial.snapshot,
        clock: { ...initial.snapshot.clock, remainingDurationCentiseconds: 1_200 }
      }),
      { command: command("clock.loadConfigured", "load-configured"), nextBout: null, type: "command" }
    )

    expect(restored).toMatchObject({ state: { snapshot: { clock: { remainingDurationCentiseconds: 18_000 } } } })

    const noConfiguredTime = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, configuredDurationCentiseconds: 0, remainingDurationCentiseconds: 0 }
    })

    expect(
      reduceBoutWorkflow(noConfiguredTime, {
        command: command("clock.loadConfigured", "load-missing"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "invalid-mode" } })
    expect(
      reduceBoutWorkflow(initial, {
        command: command("clock.configure", "configure-zero", { minutes: 0, seconds: 0 }),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "out-of-bounds" } })

    const running = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, status: "running" }
    })

    for (const [name, payload] of [
      ["clock.configure", { minutes: 1, seconds: 0 }],
      ["clock.loadConfigured", {}],
      ["clock.loadOneMinute", {}]
    ] as const) {
      expect(
        reduceBoutWorkflow(running, {
          command: command(name, `running-${name}`, payload),
          nextBout: null,
          type: "command"
        })
      ).toMatchObject({ event: { rejectionReason: "clock-running" } })
    }
  })

  it("adjusts a stopped bout clock by seconds normally and centiseconds only inside the final ten seconds", () => {
    const initial = state()

    const atTen = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, remainingDurationCentiseconds: 1_000 }
    })

    const normal = reduceBoutWorkflow(atTen, {
      command: command("clock.adjust.positive", "at-ten-plus"),
      nextBout: null,
      type: "command"
    })

    expect(normal).toMatchObject({ state: { snapshot: { clock: { remainingDurationCentiseconds: 1_100 } } } })

    const finalTen = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, remainingDurationCentiseconds: 999 }
    })

    const centisecond = reduceBoutWorkflow(finalTen, {
      command: command("clock.adjust.positive", "final-ten-plus"),
      nextBout: null,
      type: "command"
    })

    expect(centisecond).toMatchObject({
      event: { cause: "clock.adjust" },
      state: { snapshot: { clock: { remainingDurationCentiseconds: 1_000 } } }
    })

    const floor = reduceBoutWorkflow(
      createBoutWorkflowReducerState({
        ...initial.snapshot,
        clock: { ...initial.snapshot.clock, remainingDurationCentiseconds: 0 }
      }),
      { command: command("clock.adjust.negative", "time-floor"), nextBout: null, type: "command" }
    )

    expect(floor).toMatchObject({ event: { rejectionReason: "out-of-bounds" } })

    const cap = reduceBoutWorkflow(initial, {
      command: command("clock.adjust.positive", "time-cap"),
      nextBout: null,
      type: "command"
    })

    expect(cap).toMatchObject({ event: { rejectionReason: "out-of-bounds" } })

    const nonBout = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, mode: "break", remainingDurationCentiseconds: 6_000 }
    })

    expect(
      reduceBoutWorkflow(nonBout, {
        command: command("clock.adjust.negative", "break-adjust"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "invalid-mode" } })
  })

  it("starts exactly one running minute break only from a stopped bout clock and deduplicates its command identity", () => {
    const initial = state()

    const action = {
      command: command("break.start.oneMinute", "break-one-minute"),
      nextBout: null,
      type: "command"
    } as const

    const started = reduceBoutWorkflow(initial, action)
    expect(started).toMatchObject({
      event: { cause: "break.start", eventRevision: 1 },
      outcome: "applied",
      state: {
        snapshot: {
          clock: {
            configuredDurationCentiseconds: 18_000,
            mode: "break",
            remainingDurationCentiseconds: 6_000,
            status: "running"
          }
        }
      }
    })
    const duplicate = reduceBoutWorkflow(started.state, action)
    expect(duplicate).toMatchObject({ event: started.event, outcome: "duplicate" })
    expect(duplicate.state).toBe(started.state)

    const stoppedBreak = reduceBoutWorkflow(started.state, {
      command: command("clock.toggle", "stop-break"),
      nextBout: null,
      type: "command"
    })

    const restoredBout = reduceBoutWorkflow(stoppedBreak.state, {
      command: command("clock.loadConfigured", "restore-bout-duration"),
      nextBout: null,
      type: "command"
    })

    expect(restoredBout).toMatchObject({
      state: {
        snapshot: {
          clock: {
            configuredDurationCentiseconds: 18_000,
            mode: "bout",
            remainingDurationCentiseconds: 18_000,
            status: "stopped"
          }
        }
      }
    })

    const running = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, status: "running" }
    })

    expect(reduceBoutWorkflow(running, action)).toMatchObject({ event: { rejectionReason: "clock-running" } })

    const otherMode = createBoutWorkflowReducerState({
      ...initial.snapshot,
      medical: { configuredDurationCentiseconds: 30_000, remainingDurationCentiseconds: 30_000, status: "running" }
    })

    expect(reduceBoutWorkflow(otherMode, action)).toMatchObject({ event: { rejectionReason: "invalid-mode" } })
  })

  it("starts, stops, and resumes the isolated five-minute medical clock without changing the bout clock", () => {
    const initial = state()

    const start = reduceBoutWorkflow(initial, {
      command: command("medical.start", "medical-start"),
      nextBout: null,
      type: "command"
    })

    expect(start).toMatchObject({
      event: { cause: "medical.start", eventRevision: 1 },
      outcome: "applied",
      state: {
        snapshot: {
          clock: {
            configuredDurationCentiseconds: 18_000,
            mode: "bout",
            remainingDurationCentiseconds: 18_000,
            status: "stopped"
          },
          medical: { configuredDurationCentiseconds: 30_000, remainingDurationCentiseconds: 30_000, status: "running" }
        }
      }
    })

    const stopped = reduceBoutWorkflow(start.state, {
      command: command("medical.start", "medical-stop"),
      nextBout: null,
      type: "command"
    })

    expect(stopped).toMatchObject({
      event: { cause: "medical.stop", eventRevision: 2 },
      outcome: "applied",
      state: {
        snapshot: {
          clock: { mode: "bout", remainingDurationCentiseconds: 18_000, status: "stopped" },
          medical: { configuredDurationCentiseconds: 30_000, remainingDurationCentiseconds: 30_000, status: "stopped" }
        }
      }
    })

    const stoppedMedical = stopped.state.snapshot.medical
    expect(stoppedMedical).not.toBeNull()

    if (stoppedMedical === null) {
      throw new Error("Expected the medical clock to be retained while stopped")
    }

    const partiallyElapsed = createBoutWorkflowReducerState({
      ...stopped.state.snapshot,
      medical: { ...stoppedMedical, remainingDurationCentiseconds: 12_345 }
    })

    const resumed = reduceBoutWorkflow(partiallyElapsed, {
      command: command("medical.start", "medical-resume"),
      nextBout: null,
      type: "command"
    })

    expect(resumed).toMatchObject({
      event: { cause: "medical.start", eventRevision: 3 },
      outcome: "applied",
      state: { snapshot: { medical: { remainingDurationCentiseconds: 12_345, status: "running" } } }
    })

    const duplicate = reduceBoutWorkflow(resumed.state, {
      command: command("medical.start", "medical-resume"),
      nextBout: null,
      type: "command"
    })

    expect(duplicate).toMatchObject({ event: resumed.event, outcome: "duplicate" })
    expect(duplicate.state).toBe(resumed.state)

    const runningBout = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, status: "running" }
    })

    expect(
      reduceBoutWorkflow(runningBout, {
        command: command("medical.start", "medical-while-running"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { rejectionReason: "clock-running" }, state: { snapshot: runningBout.snapshot } })
  })

  it("awards yellow then cumulative red cards and atomically scores the opponent", () => {
    for (const [awarded, opponent] of [
      ["left", "right"],
      ["right", "left"]
    ] as const) {
      const initial = state()

      const yellow = reduceBoutWorkflow(initial, {
        command: command(`penalty.award.${awarded}`, `yellow-${awarded}`),
        nextBout: null,
        type: "command"
      })

      expect(yellow).toMatchObject({
        event: { cause: "penalty.award", eventRevision: 1 },
        outcome: "applied",
        state: { snapshot: { sides: { [awarded]: { redCardCount: 0, yellowCard: true } } } }
      })

      const red = reduceBoutWorkflow(yellow.state, {
        command: command(`penalty.award.${awarded}`, `red-${awarded}`),
        nextBout: null,
        type: "command"
      })

      expect(red).toMatchObject({
        event: { cause: "penalty.award", eventRevision: 2 },
        outcome: "applied",
        state: {
          snapshot: {
            lastScoredSide: opponent,
            sides: { [awarded]: { redCardCount: 1, yellowCard: true }, [opponent]: { score: 1 } }
          }
        }
      })
      expect(isBoutStateEvent(red.event)).toBe(true)

      const anotherRed = reduceBoutWorkflow(red.state, {
        command: command(`penalty.award.${awarded}`, `red-again-${awarded}`),
        nextBout: null,
        type: "command"
      })

      expect(anotherRed).toMatchObject({
        outcome: "applied",
        state: { snapshot: { sides: { [awarded]: { redCardCount: 2 }, [opponent]: { score: 2 } } } }
      })
    }
  })

  it("rejects an overflowing red award without partially changing either side", () => {
    const initial = state()

    const blocked = createBoutWorkflowReducerState({
      ...initial.snapshot,
      sides: {
        ...initial.snapshot.sides,
        left: { ...initial.snapshot.sides.left, redCardCount: Number.MAX_SAFE_INTEGER, yellowCard: true },
        right: { ...initial.snapshot.sides.right, score: Number.MAX_SAFE_INTEGER }
      }
    })

    const rejected = reduceBoutWorkflow(blocked, {
      command: command("penalty.award.left", "red-overflow"),
      nextBout: null,
      type: "command"
    })

    expect(rejected).toMatchObject({ event: { cause: "command.rejected", rejectionReason: "out-of-bounds" } })
    expect(rejected.state.snapshot).toEqual(blocked.snapshot)
  })

  it("fails closed on every P-card command until a source-backed rule table has an available owner", () => {
    for (const side of ["left", "right"] as const) {
      const initial = state()

      const rejected = reduceBoutWorkflow(initial, {
        command: command(`passivityPenalty.award.${side}`, `p-gated-${side}`),
        nextBout: null,
        type: "command"
      })

      expect(rejected).toMatchObject({ event: { cause: "command.rejected", rejectionReason: "owner-unavailable" } })
      expect(rejected.state.snapshot).toEqual(initial.snapshot)
    }
  })

  it("allows card awards while the active clock is running, rejects them during a break, and deduplicates them", () => {
    const initial = state()

    const running = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, status: "running" }
    })

    const action = {
      command: command("penalty.award.left", "running-yellow"),
      nextBout: null,
      type: "command"
    } as const

    const applied = reduceBoutWorkflow(running, action)
    expect(applied).toMatchObject({
      outcome: "applied",
      state: { snapshot: { sides: { left: { yellowCard: true } } } }
    })
    expect(reduceBoutWorkflow(applied.state, action)).toMatchObject({ event: applied.event, outcome: "duplicate" })

    const breakState = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, mode: "break", remainingDurationCentiseconds: 6_000, status: "running" }
    })

    expect(
      reduceBoutWorkflow(breakState, {
        command: command("penalty.award.left", "break-penalty.award.left"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { cause: "command.rejected", rejectionReason: "invalid-mode" } })
    expect(
      reduceBoutWorkflow(breakState, {
        command: command("passivityPenalty.award.left", "break-passivityPenalty.award.left"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({ event: { cause: "command.rejected", rejectionReason: "owner-unavailable" } })
  })

  it("resets only penalty and P-card presentation, leaving every bout value and card-caused score intact", () => {
    const current = state().snapshot

    const initial = createBoutWorkflowReducerState({
      ...current,
      sides: {
        left: { pCard: "red", redCardCount: 2, score: 7, yellowCard: true },
        right: { pCard: "yellow", redCardCount: 1, score: 9, yellowCard: true }
      }
    })

    const reset = reduceBoutWorkflow(initial, {
      command: command("cards.reset", "cards-reset"),
      nextBout: null,
      type: "command"
    })

    expect(reset).toMatchObject({
      event: { cause: "cards.reset", eventRevision: 1 },
      outcome: "applied",
      state: {
        snapshot: {
          boutId: "bout-01",
          clock: initial.snapshot.clock,
          priority: null,
          sides: {
            left: { pCard: "none", redCardCount: 0, score: 7, yellowCard: false },
            right: { pCard: "none", redCardCount: 0, score: 9, yellowCard: false }
          }
        }
      }
    })
  })

  it("undoes the latest reversible workflow transition with a compensating event and retains its original event", () => {
    const initial = state()

    const increment = reduceBoutWorkflow(initial, {
      command: command("score.increment.left", "undo-score-increment"),
      nextBout: null,
      type: "command"
    })

    const penalty = reduceBoutWorkflow(increment.state, {
      command: command("penalty.award.left", "undo-yellow-card"),
      nextBout: null,
      type: "command"
    })

    const undone = reduceBoutWorkflow(penalty.state, {
      command: command("workflow.undo", "undo-yellow-card-command"),
      nextBout: null,
      type: "command"
    })

    expect(undone).toMatchObject({
      event: {
        cause: "workflow.undo",
        eventId: "undo-yellow-card-command",
        eventRevision: 3,
        stm32RecordId: null
      },
      outcome: "applied",
      state: {
        reversibleSnapshots: [initial.snapshot],
        snapshot: { authority, eventRevision: 3, sides: { left: { score: 1, yellowCard: false } } }
      }
    })
    expect(undone.state.completedEvents.map((event) => event.eventId)).toEqual([
      "undo-score-increment",
      "undo-yellow-card",
      "undo-yellow-card-command"
    ])
    expect(undone.state.completedEvents[1]?.resultingBoutState?.sides.left.yellowCard).toBe(true)

    const secondUndo = reduceBoutWorkflow(undone.state, {
      command: command("workflow.undo", "undo-score-increment-command"),
      nextBout: null,
      type: "command"
    })

    expect(secondUndo).toMatchObject({
      event: { cause: "workflow.undo", eventRevision: 4 },
      outcome: "applied",
      state: { reversibleSnapshots: [], snapshot: { eventRevision: 4, sides: { left: { score: 0 } } } }
    })

    const emptyUndo = reduceBoutWorkflow(secondUndo.state, {
      command: command("workflow.undo", "undo-empty"),
      nextBout: null,
      type: "command"
    })

    expect(emptyUndo).toMatchObject({ event: { rejectionReason: "invalid-mode" }, outcome: "rejected" })
    expect(emptyUndo.state.snapshot).toEqual(secondUndo.state.snapshot)
  })

  it("does not make scoring-core results reversible or retain pre-result undo history", () => {
    const initial = state()

    const scored = reduceBoutWorkflow(initial, {
      command: command("score.increment.left", "before-non-reversible-rearm"),
      nextBout: null,
      type: "command"
    })

    const rearm = reduceBoutWorkflow(scored.state, {
      command: command("scoring.rearm", "non-reversible-rearm"),
      nextBout: null,
      type: "command"
    })

    const accepted = reduceBoutWorkflow(rearm.state, {
      authority: "stm32-scoring",
      operation: "scoring-rearm",
      requestId: "non-reversible-rearm",
      result: "accepted",
      stm32RecordId: "stm32-rearm-01",
      type: "stm32-workflow-result"
    })

    const undo = reduceBoutWorkflow(accepted.state, {
      command: command("workflow.undo", "undo-stm32-result"),
      nextBout: null,
      type: "command"
    })

    expect(accepted.state.reversibleSnapshots).toEqual([])
    expect(undo).toMatchObject({ event: { rejectionReason: "invalid-mode" }, outcome: "rejected" })
    expect(undo.state.snapshot).toEqual(accepted.state.snapshot)
  })

  it("clears reversible history after an authoritative snapshot load or accepted new bout", () => {
    const initial = state()

    const scored = reduceBoutWorkflow(initial, {
      command: command("score.increment.left", "new-bout-clears-undo"),
      nextBout: null,
      type: "command"
    })

    const requested = reduceBoutWorkflow(scored.state, {
      command: command("bout.new", "new-bout-clears-history"),
      nextBout: {
        boutId: "bout-02",
        clockDurationCentiseconds: 12_000,
        initialCompetition: { kind: "period", value: 1 },
        timingConfigurationRevision: "timing-02",
        weapon: "epee"
      },
      type: "command"
    })

    const fresh = reduceBoutWorkflow(requested.state, {
      authority: "stm32-scoring",
      requestId: "new-bout-clears-history",
      result: "accepted",
      stm32RecordId: "stm32-new-bout-02",
      type: "stm32-bout-reset-result"
    })

    expect(fresh).toMatchObject({ outcome: "applied", state: { reversibleSnapshots: [] } })

    const loaded = createFreshBoutWorkflowSnapshot({
      apparatusId: "apparatus-01",
      authority,
      boutId: "bout-01",
      clockDurationCentiseconds: 18_000,
      eventRevision: 2,
      initialCompetition: { kind: "match", value: 1 },
      sourceCommandIdentity: {
        apparatusId: "apparatus-01",
        commandId: "loaded-snapshot-source",
        controllerId: "console-supervisor",
        counter: 1,
        remoteId: null
      },
      timingConfigurationRevision: "timing-01",
      weapon: "foil"
    })

    const snapshotLoad = reduceBoutWorkflow(scored.state, {
      command: command("bout.snapshot.load", "snapshot-clears-history", { snapshot: loaded }),
      nextBout: null,
      type: "command"
    })

    expect(snapshotLoad).toMatchObject({ outcome: "applied", state: { reversibleSnapshots: [] } })
  })

  it("arbitrates one active writer across local, tournament, and handheld controllers", () => {
    const tournament: ControllerAuthority = {
      authorityRevision: 99,
      controllerId: "tournament-supervisor",
      kind: "tournament-controller",
      permission: "supervisor"
    }

    const handheld: ControllerAuthority = {
      authorityRevision: 0,
      controllerId: "paired-referee",
      kind: "paired-handheld",
      permission: "referee"
    }

    const initial = state()

    const toTournament = reduceBoutWorkflow(initial, {
      command: command("controller.authority.transfer", "transfer-to-tournament", { nextAuthority: tournament }),
      nextBout: null,
      type: "command"
    })

    const activeTournament = { ...tournament, authorityRevision: 5 } as const satisfies ControllerAuthority
    expect(toTournament).toMatchObject({
      event: { cause: "controller.authority.transfer", eventRevision: 1 },
      outcome: "applied",
      state: { reversibleSnapshots: [], snapshot: { authority: activeTournament } }
    })

    const displacedApplication = reduceBoutWorkflow(toTournament.state, {
      command: command("score.increment.left", "displaced-application-score"),
      nextBout: null,
      type: "command"
    })

    expect(displacedApplication).toMatchObject({ event: { rejectionReason: "wrong-controller-authority" } })

    const toHandheld = reduceBoutWorkflow(toTournament.state, {
      command: commandFrom("controller.authority.transfer", "transfer-to-handheld", activeTournament, {
        nextAuthority: handheld
      }),
      nextBout: null,
      type: "command"
    })

    const activeHandheld = { ...handheld, authorityRevision: 6 } as const satisfies ControllerAuthority
    expect(toHandheld).toMatchObject({
      outcome: "applied",
      state: { reversibleSnapshots: [], snapshot: { authority: activeHandheld } }
    })

    const displacedTournament = reduceBoutWorkflow(toHandheld.state, {
      command: commandFrom("score.increment.left", "displaced-tournament-score", activeTournament),
      nextBout: null,
      type: "command"
    })

    const handheldWrite = reduceBoutWorkflow(toHandheld.state, {
      command: commandFrom("score.increment.left", "handheld-score", activeHandheld),
      nextBout: null,
      type: "command"
    })

    expect(displacedTournament).toMatchObject({ event: { rejectionReason: "wrong-controller-authority" } })
    expect(handheldWrite).toMatchObject({ outcome: "applied", state: { snapshot: { sides: { left: { score: 1 } } } } })

    const sameTarget = reduceBoutWorkflow(state(), {
      command: command("controller.authority.transfer", "transfer-to-self", {
        nextAuthority: { ...authority, authorityRevision: 5 }
      }),
      nextBout: null,
      type: "command"
    })

    expect(sameTarget).toMatchObject({ event: { rejectionReason: "invalid-mode" }, outcome: "rejected" })

    const pending = reduceBoutWorkflow(state(), {
      command: command("scoring.rearm", "transfer-blocked-by-pending"),
      nextBout: null,
      type: "command"
    })

    const blockedTransfer = reduceBoutWorkflow(pending.state, {
      command: command("controller.authority.transfer", "transfer-while-pending", { nextAuthority: tournament }),
      nextBout: null,
      type: "command"
    })

    expect(blockedTransfer).toMatchObject({ event: { rejectionReason: "invalid-mode" }, outcome: "rejected" })
  })

  it("retains command identities beyond the event cache and fails closed at the explicit ledger capacity", () => {
    let current = state()

    const first = {
      command: command("score.increment.left", "retained-command-0"),
      nextBout: null,
      type: "command"
    } as const

    current = reduceBoutWorkflow(current, first).state

    for (let index = 1; index <= 256; index += 1) {
      const applied = reduceBoutWorkflow(current, {
        command: command("score.increment.left", `retained-command-${index}`),
        nextBout: null,
        type: "command"
      })

      expect(applied.outcome).toBe("applied")
      current = applied.state
    }

    expect(current.completedEvents).toHaveLength(256)
    expect(current.completedCommandIds).toHaveLength(257)
    expect(current.completedEvents.some((event) => event.eventId === first.command.commandId)).toBe(false)

    const oldDuplicate = reduceBoutWorkflow(current, first)
    expect(oldDuplicate).toMatchObject({ event: null, outcome: "duplicate", reason: null })
    expect(oldDuplicate.state).toBe(current)
    expect(oldDuplicate.state.snapshot.sides.left.score).toBe(257)

    const atCapacity: BoutWorkflowReducerState = Object.freeze({
      ...state(),
      completedCommandIds: Object.freeze(
        Array.from({ length: BOUT_WORKFLOW_COMMAND_ID_CAPACITY }, (_, index) => `completed-${index}`)
      )
    })

    const rejected = reduceBoutWorkflow(atCapacity, {
      command: command("score.increment.left", "over-capacity"),
      nextBout: null,
      type: "command"
    })

    expect(rejected).toMatchObject({
      event: { rejectionReason: "event-capacity-exhausted" },
      outcome: "rejected",
      reason: "event-capacity-exhausted"
    })
    expect(rejected.state).toBe(atCapacity)
    expect(rejected.state.snapshot.sides.left.score).toBe(0)
    expect(isBoutStateEvent(rejected.event)).toBe(true)

    const duplicateAtCapacity = reduceBoutWorkflow(atCapacity, {
      command: command("score.increment.left", "completed-0"),
      nextBout: null,
      type: "command"
    })

    expect(duplicateAtCapacity).toMatchObject({ event: null, outcome: "duplicate", reason: null })
    expect(duplicateAtCapacity.state).toBe(atCapacity)
  })

  it("rejects wrong apparatus or authority, running-clock destructive operations, and stale snapshots", () => {
    const initial = state()

    const differentApp = createBoutWorkflowReducerState({
      ...initial.snapshot,
      apparatusId: "another-apparatus",
      sourceCommandIdentity: { ...initial.snapshot.sourceCommandIdentity, apparatusId: "another-apparatus" }
    })

    const wrongApp = reduceBoutWorkflow(initial, {
      command: command("modifier.opt", "wrong-app"),
      nextBout: null,
      type: "command"
    })

    expect(
      reduceBoutWorkflow(differentApp, {
        command: command("modifier.opt", "wrong-app"),
        nextBout: null,
        type: "command"
      })
    ).toMatchObject({
      event: { rejectionReason: "wrong-apparatus" }
    })
    expect(wrongApp).toMatchObject({ event: { rejectionReason: "unsupported-command" } })

    const differentAuthority = createBoutWorkflowReducerState({
      ...initial.snapshot,
      authority: { ...authority, authorityRevision: 3 }
    })

    const wrongAuthority = reduceBoutWorkflow(differentAuthority, {
      command: command("modifier.opt", "wrong-authority"),
      nextBout: null,
      type: "command"
    })

    expect(wrongAuthority).toMatchObject({ event: { rejectionReason: "wrong-controller-authority" } })

    const running = createBoutWorkflowReducerState({
      ...initial.snapshot,
      clock: { ...initial.snapshot.clock, status: "running" }
    })

    expect(
      reduceBoutWorkflow(running, { command: command("bout.new", "running-new"), nextBout: null, type: "command" })
    ).toMatchObject({ event: { rejectionReason: "clock-running" } })

    const stale = reduceBoutWorkflow(initial, {
      command: command("bout.snapshot.load", "stale-load", { snapshot: initial.snapshot }),
      nextBout: null,
      type: "command"
    })

    expect(stale).toMatchObject({ event: { rejectionReason: "incompatible-snapshot-revision" } })
  })
})

describe("bout workflow boundary guards", () => {
  function withSnapshot(changes: JsonFields) {
    return createBoutWorkflowReducerState({ ...state().snapshot, ...changes })
  }

  function dispatch(
    current: BoutWorkflowReducerState,
    key: RemoteCommand["command"],
    id: string = key,
    payload: JsonFields = {}
  ) {
    return reduceBoutWorkflow(current, { type: "command", command: command(key, id, payload), nextBout: null })
  }

  it("rejects exhausted revisions and zero or overflowing scores and clocks", () => {
    const exhausted = withSnapshot({ eventRevision: Number.MAX_SAFE_INTEGER })
    expect(dispatch(exhausted, "score.increment.left").reason).toBe("out-of-bounds")
    const scored = dispatch(state(), "score.increment.right").state
    expect(dispatch(scored, "score.decrement.right").state.snapshot.sides.right.score).toBe(0)
    expect(
      dispatch(withSnapshot({ ...scored.snapshot, eventRevision: Number.MAX_SAFE_INTEGER }), "workflow.undo").reason
    ).toBe("invalid-mode")
    expect(
      dispatch({ ...scored, snapshot: { ...scored.snapshot, eventRevision: Number.MAX_SAFE_INTEGER } }, "workflow.undo")
        .reason
    ).toBe("out-of-bounds")
    const emptyClock = withSnapshot({ clock: { ...state().snapshot.clock, remainingDurationCentiseconds: 0 } })
    expect(dispatch(emptyClock, "clock.toggle").reason).toBe("out-of-bounds")
    expect(dispatch(emptyClock, "clock.adjust.negative").reason).toBe("out-of-bounds")

    const maxScore = withSnapshot({
      sides: { ...state().snapshot.sides, left: { ...state().snapshot.sides.left, score: Number.MAX_SAFE_INTEGER } }
    })

    expect(dispatch(maxScore, "score.increment.left").reason).toBe("out-of-bounds")
  })

  it("blocks control changes while the bout clock is running", () => {
    const running = dispatch(state(), "clock.toggle").state

    for (const key of [
      "bout.new",
      "scoring.rearm",
      "weapon.showOrAdvance",
      "device.sleep.request",
      "sides.swap",
      "clock.loadConfigured",
      "clock.loadOneMinute",
      "medical.start",
      "format.advance",
      "break.start.oneMinute",
      "overtime.toggle"
    ] as const) {
      expect(dispatch(running, key).outcome).toBe("rejected")
    }

    expect(dispatch(running, "clock.configure", "configure", { minutes: 1, seconds: 0 }).reason).toBe("clock-running")
    expect(dispatch(running, "bout.snapshot.load", "load", { snapshot: state().snapshot }).reason).toBe("clock-running")
  })

  it("enforces break and medical modes and toggles a medical timeout", () => {
    const breakRunning = dispatch(state(), "break.start.oneMinute").state
    const breakStopped = dispatch(breakRunning, "clock.toggle").state

    for (const key of [
      "medical.start",
      "format.advance",
      "break.start.oneMinute",
      "score.increment.left",
      "penalty.award.left"
    ] as const) {
      expect(dispatch(breakStopped, key, `again-${key}`).reason).toBe("invalid-mode")
    }

    let medical = dispatch(state(), "medical.start").state
    expect(dispatch(medical, "clock.toggle").reason).toBe("invalid-mode")
    medical = dispatch(medical, "medical.start", "stop-medical").state
    expect(medical.snapshot.medical?.status).toBe("stopped")
    medical = dispatch(medical, "medical.start", "resume-medical").state
    expect(medical.snapshot.medical?.status).toBe("running")
  })

  it("cycles all rearm delays and weapons only after correlated acceptance", () => {
    let current = state()

    for (const [index, expected] of ["one-second", "three-seconds", "five-seconds", "manual"].entries()) {
      const id = `rearm-${index}`
      current = dispatch(current, "scoring.autoRearm.advance", id).state

      const applied = reduceBoutWorkflow(current, {
        authority: "stm32-scoring",
        operation: "scoring-rearm",
        requestId: id,
        result: "accepted",
        stm32RecordId: `record-${index}`,
        type: "stm32-workflow-result"
      })

      expect(applied.state.snapshot.autoRearm).toBe(expected)
      current = applied.state
    }

    for (const [index, expected] of ["sabre", "epee", "foil"].entries()) {
      const id = `weapon-${index}`
      current = dispatch(current, "weapon.showOrAdvance", id).state
      current = reduceBoutWorkflow(current, {
        authority: "stm32-scoring",
        operation: "weapon-request",
        requestId: id,
        result: "accepted",
        stm32RecordId: `weapon-record-${index}`,
        type: "stm32-workflow-result"
      }).state
      expect(current.snapshot.weapon).toBe(expected)
    }
  })

  it("does not apply pending results after the event revision is exhausted", () => {
    const pending = dispatch(state(), "scoring.rearm").state
    const exhausted = { ...pending, snapshot: { ...pending.snapshot, eventRevision: Number.MAX_SAFE_INTEGER } }
    expect(
      reduceBoutWorkflow(exhausted, {
        authority: "stm32-scoring",
        operation: "scoring-rearm",
        requestId: "scoring.rearm",
        result: "accepted",
        stm32RecordId: "record",
        type: "stm32-workflow-result"
      }).reason
    ).toBe("stm32-rejection")
    expect(() =>
      parseScoringCoreWorkflowResult({
        authority: "stm32-scoring",
        operation: "scoring-rearm",
        requestId: "request",
        result: "rejected",
        stm32RecordId: "not-null",
        type: "stm32-workflow-result"
      })
    ).toThrow(Error)
  })
})

it("bounds competition progression and rejects stale registry state", () => {
  function send(
    current: BoutWorkflowReducerState,
    key: RemoteCommand["command"],
    id: string,
    payload: JsonFields = {}
  ) {
    return reduceBoutWorkflow(current, { type: "command", nextBout: null, command: command(key, id, payload) })
  }

  const initial = state()
  expect(send(initial, "format.retreat", "minimum").reason).toBe("out-of-bounds")
  const advanced = send(initial, "format.advance", "advance")
  expect(advanced.state.snapshot.competition.value).toBe(2)
  expect(send(advanced.state, "format.retreat", "retreat").state.snapshot.competition.value).toBe(1)

  const maximum = {
    ...initial,
    snapshot: {
      ...initial.snapshot,
      competition: { kind: "match" as const, value: COMPETITION_FORMAT_REGISTRY.bounds.match.maximum }
    }
  }

  expect(send(maximum, "format.advance", "maximum").reason).toBe("out-of-bounds")
  const invalid = { ...initial, snapshot: { ...initial.snapshot, competition: { kind: "match" as const, value: 0 } } }
  expect(send(invalid, "format.advance", "invalid").reason).toBe("out-of-bounds")

  const registry = {
    ...initial,
    snapshot: {
      ...initial.snapshot,
      competitionFormatAuthority: { ...initial.snapshot.competitionFormatAuthority, ownerId: "unknown" }
    }
  }

  expect(send(registry, "format.advance", "registry").reason).toBe("owner-unavailable")
  expect(() => createBoutWorkflowReducerState(registry.snapshot)).toThrow(/registry/)
  expect(() => createBoutWorkflowReducerState(maximum.snapshot)).not.toThrow(Error)
  expect(() =>
    createBoutWorkflowReducerState({
      ...maximum.snapshot,
      competition: { kind: "match", value: COMPETITION_FORMAT_REGISTRY.bounds.match.maximum + 1 }
    })
  ).toThrow(/registry/)
  expect(send(initial, "priority.assign.supervisor", "priority", { side: "left" }).reason).toBe("owner-unavailable")
  expect(send(initial, "bout.new", "missing-config").reason).toBe("invalid-mode")

  const zeroConfigured = {
    ...initial,
    snapshot: { ...initial.snapshot, clock: { ...initial.snapshot.clock, configuredDurationCentiseconds: 0 } }
  }

  expect(send(zeroConfigured, "clock.loadConfigured", "load").reason).toBe("invalid-mode")

  const exhaustedAuthority = {
    ...initial,
    snapshot: { ...initial.snapshot, authority: { ...authority, authorityRevision: Number.MAX_SAFE_INTEGER } }
  }

  const transfer = commandFrom("controller.authority.transfer", "transfer", exhaustedAuthority.snapshot.authority, {
    nextAuthority: { ...authority, controllerId: "different" }
  })

  expect(reduceBoutWorkflow(exhaustedAuthority, { command: transfer, nextBout: null, type: "command" }).reason).toBe(
    "out-of-bounds"
  )
})

it("rejects malformed fresh-bout and new-bout identities", () => {
  const snapshot = state().snapshot

  const fresh = {
    apparatusId: snapshot.apparatusId,
    boutId: snapshot.boutId,
    authority,
    clockDurationCentiseconds: 100,
    initialCompetition: snapshot.competition,
    sourceCommandIdentity: snapshot.sourceCommandIdentity,
    timingConfigurationRevision: "timing",
    weapon: "foil"
  }

  for (const change of [
    { clockDurationCentiseconds: 0 },
    { initialCompetition: null },
    { sourceCommandIdentity: { ...snapshot.sourceCommandIdentity, remoteId: "" } }
  ]) {
    expect(() => assertFreshBoutInput({ ...fresh, ...change })).toThrow(Error)
  }

  const next = {
    boutId: "bout-new",
    clockDurationCentiseconds: 100,
    initialCompetition: snapshot.competition,
    timingConfigurationRevision: "timing",
    weapon: "foil"
  }

  for (const change of [{ weapon: "bad" }, { initialCompetition: null }]) {
    expect(
      reduceBoutWorkflow(state(), {
        type: "command",
        command: command("bout.new", "new"),
        nextBout: { ...next, ...change }
      }).reason
    ).toBe("malformed-action")
  }

  const pending = reduceBoutWorkflow(state(), {
    type: "command",
    command: command("bout.new", "new"),
    nextBout: next
  }).state

  expect(
    reduceBoutWorkflow(
      { ...pending, snapshot: { ...pending.snapshot, boutRevision: Number.MAX_SAFE_INTEGER } },
      {
        authority: "stm32-scoring",
        requestId: "new",
        result: "accepted",
        stm32RecordId: "record",
        type: "stm32-bout-reset-result"
      }
    ).reason
  ).toBe("stm32-rejection")
})

it("rejects invalid pending requests and distinguishes snapshot and mode guards", () => {
  const initial = state()
  expect(
    reduceBoutWorkflow(initial, {
      type: "command",
      command: command("clock.toggle", "extra"),
      nextBout: null,
      extra: true
    }).reason
  ).toBe("malformed-action")
  const loaded = { ...initial.snapshot, eventRevision: 1, sourceCommandDisposition: "rejected" }
  expect(
    reduceBoutWorkflow(initial, {
      type: "command",
      command: command("bout.snapshot.load", "load", { snapshot: loaded }),
      nextBout: null
    }).reason
  ).toBe("incomplete-snapshot")

  const breakState = {
    ...initial,
    snapshot: { ...initial.snapshot, clock: { ...initial.snapshot.clock, mode: "break" as const } }
  }

  for (const key of ["clock.adjust.positive", "overtime.toggle"] as const) {
    expect(reduceBoutWorkflow(breakState, { type: "command", command: command(key, key), nextBout: null }).reason).toBe(
      "invalid-mode"
    )
  }

  const overtime = {
    ...initial,
    snapshot: { ...initial.snapshot, clock: { ...initial.snapshot.clock, mode: "overtime" as const } }
  }

  expect(
    reduceBoutWorkflow(overtime, { type: "command", command: command("clock.toggle", "overtime"), nextBout: null })
      .reason
  ).toBe("invalid-mode")
})

it("requires a record identity for accepted scoring-core workflow results", () => {
  expect(() =>
    parseScoringCoreWorkflowResult({
      authority: "stm32-scoring",
      operation: "scoring-rearm",
      requestId: "rearm",
      result: "accepted",
      stm32RecordId: "",
      type: "stm32-workflow-result"
    })
  ).toThrow(TypeError)
})

it("checks stopped medical and passivity timers before requesting safe idle", () => {
  for (const field of ["medical", "passivity"] as const) {
    for (const status of ["running", "stopped"] as const) {
      const initial = state()

      const current = {
        ...initial,
        snapshot: {
          ...initial.snapshot,
          [field]: {
            configuredDurationCentiseconds: 100,
            remainingDurationCentiseconds: 100,
            status
          }
        }
      }

      const result = reduceBoutWorkflow(current, {
        type: "command",
        command: command("device.sleep.request", "sleep"),
        nextBout: null
      })

      expect(result.state.pendingScoringCoreWorkflowAction !== null).toBe(status === "stopped")
    }
  }
})

it("rejects clock adjustments while the bout clock is running", () => {
  const initial = state()

  const running = {
    ...initial,
    snapshot: { ...initial.snapshot, clock: { ...initial.snapshot.clock, status: "running" as const } }
  }

  expect(
    reduceBoutWorkflow(running, {
      type: "command",
      command: command("clock.adjust.positive", "adjust"),
      nextBout: null
    }).reason
  ).toBe("clock-running")
})
