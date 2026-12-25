import { describe, expect, it } from "vite-plus/test"
import type { JsonFields, JsonValue } from "./input.js"
import { isDataObject } from "./input.js"
import {
  SCORING_GLOSSARY,
  SCORING_GLOSSARY_TERMS,
  SCORING_GLOSSARY_UNITS,
  assertIntegerMicroseconds,
  isIntegerMicroseconds,
  resolveScoringGlossaryTerm,
  resolveScoringGlossaryUnit,
  validateGlossaryMeasurement,
  validateScoringGlossary,
  validateScoringQuantity
} from "./scoring-glossary-and-units.js"

type MutableGlossary = {
  revision: string
  terms: Array<JsonFields>
  units: Array<JsonFields>
}

function mutableGlossary(): MutableGlossary {
  return {
    revision: SCORING_GLOSSARY.revision,
    terms: SCORING_GLOSSARY.terms.map((term) => ({ ...term, aliases: [...term.aliases] })),
    units: SCORING_GLOSSARY.units.map((unit) => ({ ...unit }))
  }
}

function expectImmutable(value: JsonValue | undefined): void {
  expect(Object.isFrozen(value)).toBe(true)

  if (isDataObject(value)) {
    for (const nestedValue of Object.values(value)) {
      expectImmutable(nestedValue)
    }
  }
}

describe("M0-02 scoring glossary and units", () => {
  it("publishes exact side, line, state, and quantity names", () => {
    expect(SCORING_GLOSSARY_TERMS.map((term) => term.canonical)).toEqual(
      expect.arrayContaining([
        "left",
        "right",
        "left.A",
        "left.B",
        "left.C",
        "right.A",
        "right.B",
        "right.C",
        "piste",
        "open",
        "closed",
        "grounded",
        "crossLine",
        "outOfRange",
        "indeterminate",
        "unavailable",
        "safeInactive",
        "atUs",
        "resistanceMilliOhms"
      ])
    )
    expect(SCORING_GLOSSARY_TERMS.some((term) => term.canonical === "A")).toBe(false)
    expect(SCORING_GLOSSARY_TERMS.some((term) => term.canonical === "saber")).toBe(false)
  })

  it("is deeply immutable and exposes only integer machine units", () => {
    expectImmutable(SCORING_GLOSSARY)
    expectImmutable(SCORING_GLOSSARY_UNITS)
    expect(SCORING_GLOSSARY_UNITS.map((unit) => unit.code)).toEqual(
      expect.arrayContaining(["us", "milliOhm", "milliVolt", "microAmp", "nanoFarad", "milliWatt"])
    )
    expect(() => validateGlossaryMeasurement({ unit: "us", value: 1.5 })).toThrow(/integer safe number/iu)
    expect(() => validateGlossaryMeasurement({ unit: "none", value: 0 })).toThrow(/unknown scoring glossary unit/iu)
    expect(() => validateGlossaryMeasurement({ unit: "millisecond", value: 1 })).toThrow(
      /unknown scoring glossary unit/iu
    )
    expect(validateGlossaryMeasurement({ unit: "milliOhm", value: 200_000 })).toEqual({
      unit: "milliOhm",
      value: 200_000
    })
  })

  it("rejects duplicate canonical names and duplicate units", () => {
    const duplicateTerm = mutableGlossary()
    duplicateTerm.terms.push({ ...duplicateTerm.terms[0] })
    expect(() => validateScoringGlossary(duplicateTerm)).toThrow(/duplicate glossary canonical name/iu)

    const duplicateUnit = mutableGlossary()
    duplicateUnit.units.push({ ...duplicateUnit.units[0] })
    expect(() => validateScoringGlossary(duplicateUnit)).toThrow(/duplicate glossary unit/iu)
  })

  it("rejects unknown unit references and unsupported unit definitions", () => {
    const unknownReference = mutableGlossary()
    const quantity = unknownReference.terms.find((term) => term.canonical === "atUs")
    expect(quantity).toBeDefined()

    if (quantity === undefined) {
      throw new Error("test fixture did not include atUs")
    }

    quantity.unit = "milliseconds"
    expect(() => validateScoringGlossary(unknownReference)).toThrow(/unknown glossary unit reference/iu)

    const unknownDefinition = mutableGlossary()
    unknownDefinition.units.push({
      ...unknownDefinition.units[0],
      code: "millisecond"
    })
    expect(() => validateScoringGlossary(unknownDefinition)).toThrow(/unknown glossary unit code/iu)
  })

  it("rejects aliases that collide with canonical names or another alias", () => {
    const canonicalCollision = mutableGlossary()
    const right = canonicalCollision.terms.find((term) => term.canonical === "right")
    expect(right).toBeDefined()

    if (right === undefined) {
      throw new Error("test fixture did not include right")
    }

    right.aliases = ["left"]
    expect(() => validateScoringGlossary(canonicalCollision)).toThrow(/ambiguous glossary alias/iu)

    const aliasCollision = mutableGlossary()
    const left = aliasCollision.terms.find((term) => term.canonical === "left")
    const rightTerm = aliasCollision.terms.find((term) => term.canonical === "right")
    expect(left).toBeDefined()
    expect(rightTerm).toBeDefined()

    if (left === undefined || rightTerm === undefined) {
      throw new Error("test fixture did not include both sides")
    }

    left.aliases = ["position"]
    rightTerm.aliases = ["position"]
    expect(() => validateScoringGlossary(aliasCollision)).toThrow(/ambiguous glossary alias/iu)
  })

  it("rejects generic overloaded names even when they are otherwise unique", () => {
    const overloaded = mutableGlossary()
    overloaded.terms.push({
      ...overloaded.terms[0],
      aliases: [],
      canonical: "A"
    })
    expect(() => validateScoringGlossary(overloaded)).toThrow(/overloaded glossary name/iu)
  })

  it("resolves canonical terms and rejects ambiguous or unknown lookups", () => {
    expect(resolveScoringGlossaryTerm("left.A")).toMatchObject({ kind: "line", unit: null })
    expect(resolveScoringGlossaryTerm("ATus")).toMatchObject({ canonical: "atUs", unit: "us" })
    expect(() => resolveScoringGlossaryTerm("line")).toThrow(/unknown scoring glossary term/iu)
  })

  it("enforces integer microseconds for every internal timing field", () => {
    expect(isIntegerMicroseconds(0)).toBe(true)
    expect(isIntegerMicroseconds(2_000)).toBe(true)
    expect(isIntegerMicroseconds(-1)).toBe(false)
    expect(isIntegerMicroseconds(2.5)).toBe(false)
    expect(() => assertIntegerMicroseconds(2.5, "qualifiedAtUs")).toThrow(/microsecond/iu)
    expect(validateScoringQuantity("qualifiedAtUs", 13_000)).toBe(13_000)
    expect(() => validateScoringQuantity("qualifiedAtUs", 13)).not.toThrow(Error)
    expect(() => validateScoringQuantity("qualifiedAtUs", 13.1)).toThrow(/microsecond/iu)
    expect(validateScoringQuantity("wallAtUs", -1)).toBe(-1)
    expect(() => validateScoringQuantity("wallAtUs", 1.1)).toThrow(/Unix-epoch/iu)
    expect(() => validateScoringQuantity("piste", 1)).toThrow(/not a measurable/iu)
  })

  it("returns a fresh immutable glossary when validating external data", () => {
    const candidate = mutableGlossary()
    const validated = validateScoringGlossary(candidate)
    expect(validated).not.toBe(candidate)
    expectImmutable(validated)
    expect(() => {
      candidate.terms[0].canonical = "changed"
    }).not.toThrow(Error)
    expect(validated.terms[0].canonical).not.toBe("changed")
  })
})

describe("glossary input boundaries", () => {
  it("identifies non-string revision values", () => {
    expect(() => validateScoringGlossary({ ...SCORING_GLOSSARY, revision: 42 })).toThrow(
      "Unsupported scoring glossary revision: 42"
    )
  })

  it("rejects malformed containers and property descriptors without invoking accessors", () => {
    for (const value of [
      null,
      [],
      new Date(),
      {},
      { ...mutableGlossary(), extra: true },
      { ...mutableGlossary(), revision: "unknown" },
      { ...mutableGlossary(), terms: [] },
      { ...mutableGlossary(), units: [] }
    ]) {
      expect(() => validateScoringGlossary(value)).toThrow(Error)
    }

    const accessor = mutableGlossary()
    Object.defineProperty(accessor, "revision", {
      enumerable: true,
      get() {
        throw new Error("accessor executed")
      }
    })
    expect(() => validateScoringGlossary(accessor)).toThrow(/enumerable data/)
    const hidden = mutableGlossary()
    Object.defineProperty(hidden, "revision", { enumerable: false })
    expect(() => validateScoringGlossary(hidden)).toThrow(/enumerable data/)
  })

  it("rejects malformed unit and term fields", () => {
    for (const [field, value] of Object.entries({
      dimension: "unknown",
      fieldSuffix: "",
      integerOnly: 1,
      nonNegative: 1,
      symbol: "",
      toSiFactor: 0
    })) {
      const candidate = mutableGlossary()
      candidate.units[0]![field] = value
      expect(() => validateScoringGlossary(candidate)).toThrow(Error)
    }

    for (const [field, value] of Object.entries({
      canonical: " ",
      definition: "",
      kind: "unknown",
      aliases: null,
      unit: "us"
    })) {
      const candidate = mutableGlossary()
      candidate.terms[0]![field] = value
      expect(() => validateScoringGlossary(candidate)).toThrow(Error)
    }

    const missingUnit = mutableGlossary()
    missingUnit.terms = [
      { aliases: [], canonical: "duration", definition: "Elapsed time", kind: "quantity", unit: null }
    ]
    expect(() => validateScoringGlossary(missingUnit)).toThrow(/must declare a unit/)
    const alias = mutableGlossary()
    alias.terms[0]!.aliases = ["A"]
    expect(() => validateScoringGlossary(alias)).toThrow(/Overloaded glossary alias/)
    const unknownReference = mutableGlossary()
    unknownReference.units = unknownReference.units.filter((unit) => unit.code !== "us")
    expect(() => validateScoringGlossary(unknownReference)).toThrow(/Unknown glossary unit reference/)
  })

  it("resolves aliases and enforces measurement domains", () => {
    for (const label of [null, "", 1]) {
      expect(() => resolveScoringGlossaryTerm(label)).toThrow(Error)
    }

    const custom = validateScoringGlossary({
      ...mutableGlossary(),
      terms: [{ aliases: ["other-name"], canonical: "custom", definition: "Custom term", kind: "line", unit: null }]
    })

    expect(resolveScoringGlossaryTerm("other-name", custom).canonical).toBe("custom")

    const reduced = validateScoringGlossary({
      ...custom,
      units: [SCORING_GLOSSARY_UNITS.find((unit) => unit.code !== "us")]
    })

    expect(() => resolveScoringGlossaryUnit("us", reduced)).toThrow(/Unknown scoring glossary unit/)
    expect(() => validateGlossaryMeasurement({ unit: "us", value: -1 })).toThrow(/non-negative/)

    for (const term of SCORING_GLOSSARY_TERMS.filter((term) => term.kind === "quantity" && term.unit !== "us")) {
      expect(validateScoringQuantity(term.canonical, 1)).toBe(1)
    }
  })
})
