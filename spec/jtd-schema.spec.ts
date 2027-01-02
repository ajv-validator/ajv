import type AjvJTD from "../dist/jtd"
import type {SchemaObject, JTDParser} from "../dist/jtd"
import _AjvJTD from "./ajv_jtd"
import getAjvInstances from "./ajv_instances"
import {withStandalone} from "./ajv_standalone"
import * as jtdValidationTests from "./json-typedef-spec/tests/validation.json"
import * as jtdInvalidSchemasTests from "./json-typedef-spec/tests/invalid_schemas.json"
import * as jtdEmptySchemaTests from "./jtd_empty_schema_tests.json"
// tests from https://github.com/nst/JSONTestSuite
import * as jsonParseTests from "./json_parse_tests.json"
import * as assert from "assert"
import AjvPack from "../dist/standalone/instance"

interface TestCase {
  schema: SchemaObject
  instance: unknown
  errors: TestCaseError[]
}

interface TestCaseError {
  instancePath: string[]
  schemaPath: string[]
}

interface JSONParseTest {
  name: string
  valid: boolean | null
  json: string
  data?: unknown
  only?: boolean
  skip?: boolean
}

interface JSONParseTestSuite {
  suite: string
  tests: JSONParseTest[]
}

interface JTDError {
  instancePath: string
  schemaPath: string
}

// const ONLY: RegExp[] = [
//   "empty",
//   "ref",
//   "type",
//   "enum",
//   "elements",
//   "properties",
//   "optionalProperties",
//   "discriminator",
//   "values",
// ].map((s) => new RegExp(`(^|.*\\s)${s}\\s.*-`))

const ONLY: RegExp[] = []

const validationTests = {...jtdValidationTests, ...jtdEmptySchemaTests}

describe("JSON Type Definition", () => {
  describe("validation", function () {
    this.timeout(10000)
    let ajvs: AjvJTD[]

    before(() => {
      ajvs = getAjvInstances(_AjvJTD, {
        allErrors: true,
        inlineRefs: false,
        code: {es5: true, lines: true, optimize: false},
      }) as AjvJTD[]
      ajvs.forEach((ajv) => (ajv.opts.code.source = true))
    })

    for (const testName in validationTests) {
      const {schema, instance, errors} = validationTests[testName] as TestCase
      const valid = errors.length === 0
      describeOnly(testName, () =>
        it(`should be ${valid ? "valid" : "invalid"}`, () =>
          withStandalone(ajvs).forEach((ajv) => {
            // console.log(ajv.compile(schema).toString())
            // console.log(ajv.validate(schema, instance), ajv.errors)
            assert.strictEqual(ajv.validate(schema, instance), valid)
            const opts = ajv instanceof AjvPack ? ajv.ajv.opts : ajv.opts
            if (opts.allErrors) {
              assert.deepStrictEqual(cleanErrors(ajv.errors), valid ? null : convertErrors(errors))
            }
          }))
      )
    }

    function cleanErrors(errors?: JTDError[] | null): JTDError[] | null | undefined {
      if (errors) {
        return sortErrors(errors.map(({instancePath, schemaPath}) => ({instancePath, schemaPath})))
      }
      return errors
    }

    function convertErrors(errors: TestCaseError[]): JTDError[] | null | undefined {
      return sortErrors(
        errors.map((e) => ({
          instancePath: jsonPointer(e.instancePath),
          schemaPath: jsonPointer(e.schemaPath),
        }))
      )
    }

    function sortErrors(errors?: JTDError[] | null): JTDError[] | null | undefined {
      if (errors) {
        errors.sort(
          (e1: JTDError, e2: JTDError) =>
            e1.schemaPath.localeCompare(e2.schemaPath) ||
            e1.instancePath.localeCompare(e2.instancePath)
        )
      }
      return errors
    }

    function jsonPointer(error: string[]): string {
      return error.map((s) => `/${s}`).join("")
    }
  })

  describe("invalid schemas", () => {
    let ajv: AjvJTD
    before(() => (ajv = new _AjvJTD()))

    for (const testName in jtdInvalidSchemasTests) {
      const schema = jtdInvalidSchemasTests[testName]
      describe(testName, () =>
        it("should be invalid schema", () => assert.throws(() => ajv.compile(schema)))
      )
    }
  })

  describe("serialize", () => {
    const ajv = new _AjvJTD()

    for (const testName in validationTests) {
      const {schema, instance, errors} = validationTests[testName] as TestCase
      const valid = errors.length === 0
      if (!valid) continue
      describe(testName, () =>
        it(`should serialize data`, () => {
          const serialize = ajv.compileSerializer(schema)
          // console.log(serialize.toString())
          assert.deepStrictEqual(JSON.parse(serialize(instance)), instance)
        })
      )
    }
  })

  describe("serialize special numeric values", () => {
    describe("fast", () => {
      const ajv = new _AjvJTD({specialNumbers: "fast"})

      it(`should serialize Infinity to literal`, () => {
        const serialize = ajv.compileSerializer({type: "float64"})
        const res = serialize(Infinity)
        assert.equal(res, "Infinity")
        assert.throws(() => JSON.parse(res))
      })
      it(`should serialize -Infinity to literal`, () => {
        const serialize = ajv.compileSerializer({type: "float64"})
        const res = serialize(-Infinity)
        assert.equal(res, "-Infinity")
        assert.throws(() => JSON.parse(res))
      })
      it(`should serialize NaN to literal`, () => {
        const serialize = ajv.compileSerializer({type: "float64"})
        const res = serialize(NaN)
        assert.equal(res, "NaN")
        assert.throws(() => JSON.parse(res))
      })
    })
    describe("to null", () => {
      const ajv = new _AjvJTD({specialNumbers: "null"})

      it(`should serialize Infinity to null`, () => {
        const serialize = ajv.compileSerializer({type: "float64"})
        const res = serialize(Infinity)
        assert.equal(res, "null")
        assert.equal(JSON.parse(res), null)
      })
      it(`should serialize -Infinity to null`, () => {
        const serialize = ajv.compileSerializer({type: "float64"})
        const res = serialize(-Infinity)
        assert.equal(res, "null")
        assert.equal(JSON.parse(res), null)
      })
      it(`should serialize NaN to null`, () => {
        const serialize = ajv.compileSerializer({type: "float64"})
        const res = serialize(NaN)
        assert.equal(res, "null")
        assert.equal(JSON.parse(res), null)
      })
    })
  })

  describe("validation options and schema errors", () => {
    it("should validate enum in a loop with loopEnum option", () => {
      const validate = new _AjvJTD({loopEnum: 2}).compile({enum: ["a", "b"]})
      assert.strictEqual(validate("b"), true)
      assert.strictEqual(validate("c"), false)
    })

    it("should remove additional properties with removeAdditional option", () => {
      const ajv = new _AjvJTD({removeAdditional: true})
      const validate = ajv.compile({properties: {a: {type: "string"}}})
      const data = {a: "x", b: 1}
      assert.strictEqual(validate(data), true)
      assert.deepStrictEqual(data, {a: "x"})
    })

    it("should reject additional properties in discriminator mapping with many properties", () => {
      const properties: Record<string, SchemaObject> = {}
      const data: Record<string, unknown> = {tag: "x"}
      for (let i = 0; i < 9; i++) {
        properties[`p${i}`] = {type: "string"}
        data[`p${i}`] = "a"
      }
      const validate = new _AjvJTD().compile({discriminator: "tag", mapping: {x: {properties}}})
      assert.strictEqual(validate(data), true)
      assert.strictEqual(validate({...data, q: 1}), false)
    })

    it("should validate inlined definition without code.source option", () => {
      const validate = new _AjvJTD().compile({definitions: {a: {type: "string"}}, ref: "a"})
      assert.strictEqual(validate("x"), true)
      assert.strictEqual(validate(1), false)
    })

    it("should throw if form keyword is used in metadata", () => {
      assert.throws(
        () => new _AjvJTD().compile({metadata: {type: "string"}}),
        /JTD: "type" cannot be used in this schema location/
      )
    })
  })

  describe("serializer and parser compilation", () => {
    const ajv = new _AjvJTD()

    it("should throw on a missing definition", () => {
      assert.throws(() => ajv.compileSerializer({ref: "missing"}), /No definition missing/)
      assert.throws(() => ajv.compileParser({ref: "missing"}), /No definition missing/)
    })

    it("should throw if properties and optionalProperties overlap", () => {
      const schema = {properties: {a: {type: "string"}}, optionalProperties: {a: {type: "string"}}}
      assert.throws(() => ajv.compileSerializer(schema), /overlap/)
    })

    it("should serialize additional properties without declared properties", () => {
      const serialize = ajv.compileSerializer({properties: {}, additionalProperties: true})
      const data = {a: 1, b: "x"}
      assert.deepStrictEqual(JSON.parse(serialize(data)), data)
    })

    it("should escape characters in serialized strings", () => {
      const serialize = ajv.compileSerializer({type: "string"})
      const str = 'a"\\\n\u0001'
      assert.strictEqual(serialize(str), JSON.stringify(str))
    })

    it("should fail parsing on unexpected end of a number or a string", () => {
      const parseNumber = ajv.compileParser({type: "float64"})
      assert.strictEqual(parseNumber("-"), undefined)
      assert.strictEqual(parseNumber.message, "unexpected end")
      const parseString = ajv.compileParser({type: "string"})
      assert.strictEqual(parseString('"\\u12'), undefined)
      assert.strictEqual(parseString.message, "unexpected end")
    })
  })

  describe("parse", () => {
    let ajv: AjvJTD
    before(() => (ajv = new _AjvJTD()))

    for (const testName in validationTests) {
      const {schema, instance, errors} = validationTests[testName] as TestCase
      const valid = errors.length === 0
      describeOnly(testName, () => {
        if (valid) {
          it(`should parse valid JSON string`, () => {
            const parse = ajv.compileParser(schema)
            // console.log(schema, instance, `"${JSON.stringify(instance)}"`, parse.toString())
            shouldParse(parse, JSON.stringify(instance), instance)
            shouldParse(parse, `  ${JSON.stringify(instance, null, 2)}  `, instance)
          })
        } else {
          it(`should return undefined on invalid JSON string`, () => {
            const parse = ajv.compileParser(schema)
            // console.log(parse.toString())
            shouldFail(parse, JSON.stringify(instance))
            shouldFail(parse, `  ${JSON.stringify(instance, null, 2)}  `)
          })
        }
      })
    }

    describe("enum with alternate JSON string encodings", () => {
      it("should accept unicode escapes for enum values", () => {
        const parse = ajv.compileParser({enum: ["Active"]})
        shouldParse(parse, '"\\u0041ctive"', "Active")
      })

      it("should accept escaped solidus in enum values", () => {
        const parse = ajv.compileParser({enum: ["A/B"]})
        shouldParse(parse, '"A\\/B"', "A/B")
      })

      it("should round-trip serializer output for enum values", () => {
        const schema = {enum: ["Active", "x\u200dy"]}
        const parse = ajv.compileParser(schema)
        const serialize = ajv.compileSerializer(schema)
        for (const value of schema.enum) {
          shouldParse(parse, serialize(value), value)
        }
      })

      it("should reject values not in the enum", () => {
        const parse = ajv.compileParser({enum: ["Active"]})
        shouldFail(parse, '"Inactive"')
      })
    })
  })

  describe("parse tests nst/JSONTestSuite", () => {
    const ajv = new _AjvJTD()
    const parseJson: JTDParser = ajv.compileParser({})
    const parse: {[K in "string" | "number" | "array" | "object"]: JTDParser} = {
      string: ajv.compileParser({elements: {type: "string"}}),
      number: ajv.compileParser({elements: {type: "float64"}}),
      array: ajv.compileParser({elements: {}}),
      object: ajv.compileParser({values: {}}),
    }

    for (const {suite, tests} of jsonParseTests as JSONParseTestSuite[]) {
      describe(suite, () => {
        for (const test of tests) {
          const {valid, name, json, data} = test
          if (valid) {
            it(`should parse ${name}`, () => shouldParse(parseJson, json, data))
            if (suite in parse) {
              _it(test)(`should parse as ${suite}: ${name}`, () =>
                shouldParse(parse[suite], json, data)
              )
            }
          } else if (valid === false) {
            it(`should fail parsing ${name}`, () => shouldFail(parseJson, json))
            if (suite in parse) {
              _it(test)(`should fail parsing as ${suite}: ${name}`, () =>
                shouldFail(parse[suite], json)
              )
            }
          }
        }
      })
    }
  })
})

type TestFunc = typeof it | typeof it.only | typeof it.skip

function _it({only, skip}: JSONParseTest): TestFunc {
  return skip ? it.skip : only ? it.only : it
}

function shouldParse(parse: JTDParser, str: string, res: unknown): void {
  assert.deepStrictEqual(parse(str), res)
  assert.strictEqual(parse.message, undefined)
  assert.strictEqual(parse.position, undefined)
}

function shouldFail(parse: JTDParser, str: string): void {
  assert.strictEqual(parse(str), undefined)
  assert.strictEqual(typeof parse.message, "string")
  assert.strictEqual(typeof parse.position, "number")
}

function describeOnly(name: string, func: () => void) {
  if (ONLY.length === 0 || ONLY.some((p) => p.test(name))) {
    describe(name, func)
  } else {
    describe.skip(name, func)
  }
}
