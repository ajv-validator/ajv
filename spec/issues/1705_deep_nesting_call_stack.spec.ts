import _Ajv from "../ajv"
import _Ajv2020 from "../ajv2020"
import type {SchemaObject} from "../.."
import standaloneCode from "../../dist/standalone"
import * as requireFromString from "require-from-string"
import * as assert from "assert"

const COUNT = 3000

describe("schemas with thousands of items in one keyword (issues #1705, #2633, #2641)", function () {
  this.timeout(20000)

  const last = `p${COUNT - 1}`

  const tests: Record<string, {schema: SchemaObject; valid: unknown; invalid: unknown}> = {
    anyOf: {
      schema: {anyOf: list((name) => ({const: name}))},
      valid: last,
      invalid: "other",
    },
    oneOf: {
      schema: {oneOf: list((name) => ({const: name}))},
      valid: last,
      invalid: "other",
    },
    allOf: {
      schema: {allOf: list((name) => ({properties: {[name]: {type: "string"}}}))},
      valid: {[last]: "a"},
      invalid: {[last]: 1},
    },
    properties: {
      schema: {properties: map(() => ({type: "string"}))},
      valid: {[last]: "a"},
      invalid: {[last]: 1},
    },
    patternProperties: {
      schema: {patternProperties: map(() => ({type: "string"}))},
      valid: {[last]: "a"},
      invalid: {[last]: 1},
    },
    dependentSchemas: {
      schema: {dependentSchemas: map(() => ({required: ["a"]}))},
      valid: {[last]: 1, a: 1},
      invalid: {[last]: 1},
    },
    prefixItems: {
      schema: {prefixItems: list(() => ({type: "number"}))},
      valid: list(() => 1),
      invalid: list((name) => (name === last ? "a" : 1)),
    },
  }

  for (const keyword in tests) {
    const {schema, valid, invalid} = tests[keyword]

    it(`should compile and validate "${keyword}"`, () => {
      // support of unevaluated* keywords changes the code of `anyOf`
      const ajv = new (keyword === "anyOf" ? _Ajv : _Ajv2020)({strict: false})
      const validate = ajv.compile(schema)
      assert.strictEqual(validate(valid), true)
      assert.strictEqual(validate(invalid), false)
    })
  }

  it("should compile with $comment that looks like a declaration", () => {
    const ajv = new _Ajv({$comment: () => undefined})
    const validate = ajv.compile({
      allOf: list((name) => ({$comment: "using const", not: {const: name}})),
    })
    assert.strictEqual(validate("other"), true)
    assert.strictEqual(validate(last), false)
  })

  it("should generate standalone code", () => {
    const ajv = new _Ajv({code: {source: true}})
    const validate = requireFromString(standaloneCode(ajv, ajv.compile(tests.anyOf.schema)))
    assert.strictEqual(validate(last), true)
    assert.strictEqual(validate("other"), false)
    assert.strictEqual(validate.errors.length, COUNT + 1)
  })

  function list<T>(f: (name: string) => T): T[] {
    return Array.from({length: COUNT}, (_, i) => f(`p${i}`))
  }

  function map<T>(f: () => T): Record<string, T> {
    return Object.fromEntries(list((name) => [name, f()]))
  }
})
