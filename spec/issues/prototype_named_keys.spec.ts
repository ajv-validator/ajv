import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject, AnyValidateFunction} from "../../dist/core"
import _Ajv2020 from "../ajv2020"
import _AjvJTD from "../ajv_jtd"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

const names = Object.getOwnPropertyNames(Object.prototype)
const own = (name: string, value: unknown): Record<string, unknown> => ({[name]: value})

describe("data keys named like Object.prototype members", function () {
  let ajvs: (AjvCore | AjvPack)[]

  this.timeout(20000)

  before(() => {
    ajvs = withStandalone(
      getAjvInstances(_Ajv2020, {
        allErrors: true,
        ownProperties: true,
        inlineRefs: false,
        code: {es5: true},
      })
    )
  })

  describe("unevaluatedProperties", () => {
    it("should report them after patternProperties", () => {
      assertUnevaluated(
        {
          type: "object",
          properties: {a: {}},
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        (name) => ({a: 1, "x-1": 1, [name]: 1})
      )
      assertEvaluated(
        {
          type: "object",
          patternProperties: {"^[_a-z]": true},
          unevaluatedProperties: false,
        },
        (name) => ({[name]: 1})
      )
    })

    it("should report them after anyOf with properties in the passing branch", () => {
      assertUnevaluated(
        {
          type: "object",
          anyOf: [{required: ["a"], patternProperties: {"^x-": true}}, {properties: {b: {}}}],
          unevaluatedProperties: false,
        },
        (name) => ({b: 1, [name]: 1})
      )
    })

    it("should report them after anyOf with patternProperties in the passing branch", () => {
      assertUnevaluated(
        {
          type: "object",
          anyOf: [
            {required: ["a"], patternProperties: {"^x-": true}},
            {patternProperties: {"^y-": true}},
          ],
          unevaluatedProperties: false,
        },
        (name) => ({"y-1": 1, [name]: 1})
      )
      assertEvaluated(
        {
          type: "object",
          anyOf: [
            {required: ["a"], patternProperties: {"^x-": true}},
            {patternProperties: {"^[_a-z]": true}},
          ],
          unevaluatedProperties: false,
        },
        (name) => ({[name]: 1})
      )
    })

    it("should report them after oneOf", () => {
      assertUnevaluated(
        {
          type: "object",
          oneOf: [
            {required: ["a"], patternProperties: {"^x-": true}},
            {required: ["b"], properties: {b: {}}},
          ],
          unevaluatedProperties: false,
        },
        (name) => ({b: 1, [name]: 1})
      )
    })

    it("should report them after dependentSchemas", () => {
      assertUnevaluated(
        {
          type: "object",
          properties: {a: {}},
          dependentSchemas: {a: {patternProperties: {"^x-": true}}},
          unevaluatedProperties: false,
        },
        (name) => ({a: 1, "x-1": 1, [name]: 1})
      )
    })

    it("should report them after if and then", () => {
      assertUnevaluated(
        {
          type: "object",
          if: {patternProperties: {"^x-": true}},
          then: {properties: {a: {}}},
          unevaluatedProperties: false,
        },
        (name) => ({a: 1, "x-1": 1, [name]: 1})
      )
    })

    it("should report them after $ref", () => {
      assertUnevaluated(
        {
          type: "object",
          $ref: "#/$defs/x",
          unevaluatedProperties: false,
          $defs: {x: {patternProperties: {"^x-": true}}},
        },
        (name) => ({"x-1": 1, [name]: 1})
      )
    })

    it("should report them after $ref to the schema being compiled", () => {
      assertUnevaluated(
        {
          type: "object",
          properties: {a: true, child: {$ref: "#/$defs/c"}},
          $defs: {c: {type: "object", $ref: "#", unevaluatedProperties: false}},
        },
        (name) => ({child: {[name]: 1}})
      )
    })

    it("should report a key that polluted Object.prototype has as true, after $ref to the schema being compiled", () => {
      const validators = compile({
        type: "object",
        properties: {a: true, child: {$ref: "#/$defs/c"}},
        $defs: {c: {type: "object", $ref: "#", unevaluatedProperties: false}},
      })
      const proto = Object.prototype as Record<string, unknown>
      proto.polluted = true
      try {
        for (const validate of validators) {
          assert.strictEqual(validate({child: {polluted: 1}}), false)
        }
      } finally {
        delete proto.polluted
      }
    })

    it("should report them after $dynamicRef", () => {
      assertUnevaluated(
        {
          $id: "https://example.com/prototype-named-keys",
          $dynamicAnchor: "meta",
          type: "object",
          properties: {a: true, child: {$dynamicRef: "#meta", unevaluatedProperties: false}},
        },
        (name) => ({child: {[name]: 1}})
      )
    })

    it("should treat them as evaluated by properties, also after $ref", () => {
      for (const name of names) {
        const cases: [AnySchemaObject, object][] = [
          [{type: "object", properties: {[name]: true}, unevaluatedProperties: false}, {[name]: 1}],
          [
            {
              type: "object",
              properties: {[name]: true, child: {$ref: "#/$defs/c"}},
              $defs: {c: {type: "object", $ref: "#", unevaluatedProperties: false}},
            },
            {child: {[name]: 1}},
          ],
        ]
        for (const [schema, data] of cases) {
          for (const validate of compile(schema)) assert.strictEqual(validate(data), true, name)
        }
      }
    })

    function assertUnevaluated(schema: AnySchemaObject, data: (name: string) => object): void {
      for (const validate of compile(schema)) {
        for (const name of names) {
          assert.strictEqual(validate(data(name)), false, name)
          assert.ok(
            validate.errors?.some(
              (e) => e.keyword === "unevaluatedProperties" && e.params.unevaluatedProperty === name
            ),
            name
          )
        }
      }
    }

    function assertEvaluated(schema: AnySchemaObject, data: (name: string) => object): void {
      for (const validate of compile(schema)) {
        for (const name of names) assert.strictEqual(validate(data(name)), true, name)
      }
    }
  })

  describe("uniqueItems", () => {
    it("should report them as duplicate items", () => {
      for (const validate of compile({type: "array", items: {type: "string"}, uniqueItems: true})) {
        for (const name of names) {
          assert.strictEqual(validate([name, name]), false, name)
          assert.deepStrictEqual(validate.errors?.[0].params, {i: 0, j: 1}, name)
          assert.strictEqual(validate([name, "x"]), true, name)
        }
      }
    })

    it("should report them and them without the last character as duplicates of two types", () => {
      const schema = {type: "array", items: {type: ["string", "number"]}, uniqueItems: true}
      for (const validate of compile(schema)) {
        for (const item of [...names, ...names.map((name) => name.slice(0, -1))]) {
          assert.strictEqual(validate([item, item]), false, item)
          assert.deepStrictEqual(validate.errors?.[0].params, {i: 0, j: 1}, item)
          assert.strictEqual(validate([item, 1]), true, item)
        }
      }
    })
  })

  describe("keywords naming them", () => {
    const options = {allErrors: true, ownProperties: true, inlineRefs: false, code: {es5: true}}
    let keywordAjvs: (AjvCore | AjvPack)[]
    let loopAjvs: (AjvCore | AjvPack)[]
    let jtdAjvs: (AjvCore | AjvPack)[]

    before(() => {
      const extra = {useDefaults: true, $data: true}
      keywordAjvs = withStandalone(getAjvInstances(_Ajv2020, options, extra))
      loopAjvs = withStandalone(getAjvInstances(_Ajv2020, options, {loopRequired: 1}))
      jtdAjvs = withStandalone(getAjvInstances(_AjvJTD, options))
    })

    it("should require them only when own, in unrolled and looped lists", () => {
      for (const name of names) {
        const schema: AnySchemaObject = {type: "object", required: ["a", name]}
        const looped = loopAjvs.map((ajv) => ajv.compile(schema))
        for (const validate of [...compileKeywords(schema), ...looped]) {
          assert.strictEqual(validate({a: 1}), false, name)
          assert.strictEqual(validate.errors?.[0].params.missingProperty, name)
          assert.strictEqual(validate(own(name, 1)), false, name)
          assert.strictEqual(validate.errors[0].params.missingProperty, "a")
          assert.strictEqual(validate({a: 1, ...own(name, 1)}), true, name)
        }
      }
    })

    it("should check each of them once in a required list compiled as a loop", () => {
      const required = [...Array<string>(1000).fill("toString"), "a", "constructor"]
      const extra = {loopRequired: 1, validateSchema: false}
      for (const ajv of getAjvInstances(_Ajv2020, {allErrors: true}, extra)) {
        const validate = ajv.compile({type: "object", required})
        assert.ok(validate.toString().length < 10000)
        assert.strictEqual(validate({a: 1, toString: 1}), false)
        assert.strictEqual(validate({a: 1, toString: 1, constructor: 1}), true)
      }
    })

    it("should apply properties to them only when own", () => {
      for (const name of names) {
        const schema = {type: "object", properties: {[name]: {type: "number"}}}
        for (const validate of compileKeywords(schema)) {
          assert.strictEqual(validate({}), true, name)
          assert.strictEqual(validate(own(name, "x")), false, name)
          assert.strictEqual(validate(own(name, 1)), true, name)
        }
      }
    })

    it("should not report them as additional when defined in properties", () => {
      for (const name of names) {
        const schema = {type: "object", properties: {[name]: {}}, additionalProperties: false}
        for (const validate of compileKeywords(schema)) {
          assert.strictEqual(validate(own(name, 1)), true, name)
          assert.strictEqual(validate({a: 1}), false, name)
        }
      }
    })

    it("should trigger dependentRequired and dependentSchemas only when own", () => {
      for (const name of names) {
        const schemas = [{dependentRequired: {[name]: ["a"]}}, {dependentSchemas: {[name]: false}}]
        for (const schema of schemas) {
          for (const validate of compileKeywords({type: "object", ...schema})) {
            assert.strictEqual(validate({}), true, name)
            assert.strictEqual(validate(own(name, 1)), false, name)
          }
        }
      }
    })

    it("should assign their defaults when not own, apart from ignored __proto__", () => {
      for (const name of names.filter((n) => n !== "__proto__")) {
        const schema = {type: "object", properties: {[name]: {type: "string", default: "x"}}}
        for (const validate of compileKeywords(schema)) {
          const data = {}
          assert.strictEqual(validate(data), true, name)
          assert.strictEqual(Object.getOwnPropertyDescriptor(data, name)?.value, "x", name)
        }
      }
    })

    it("should not assign a default to __proto__", () => {
      const schema = {type: "object", properties: {["__proto__"]: {type: "object", default: {}}}}
      for (const validate of compileKeywords(schema)) {
        const data = Object.create(null)
        assert.strictEqual(validate(data), true)
        assert.strictEqual(Object.getOwnPropertyNames(data).length, 0)
        const plain = {}
        assert.strictEqual(validate(plain), true)
        assert.strictEqual(Object.getPrototypeOf(plain), Object.prototype)
        assert.strictEqual(validate(own("__proto__", 1)), false)
        assert.strictEqual(validate(own("__proto__", {})), true)
      }
    })

    it("should resolve $data references to them only when own", () => {
      for (const name of names) {
        const schema = {
          type: "object",
          properties: {a: {type: "number", maximum: {$data: `1/${name}`}}},
        }
        for (const validate of compileKeywords(schema)) {
          assert.strictEqual(validate({a: 5}), true, name)
          assert.strictEqual(validate({a: 5, ...own(name, 3)}), false, name)
          assert.strictEqual(validate({a: 5, ...own(name, 6)}), true, name)
        }
      }
    })

    it("should report them as not defined with strictRequired", () => {
      const ajv = new _Ajv2020({strictRequired: true})
      for (const name of names) {
        const schema = {type: "object", properties: {a: {}}, required: [name]}
        assert.throws(() => ajv.compile(schema), /is not defined/, name)
      }
      for (const name of names) {
        ajv.compile({type: "object", properties: {[name]: {}}, required: [name]})
      }
    })

    it("should apply JTD properties and optionalProperties to them only when own", () => {
      for (const name of names.filter((n) => n !== "__proto__")) {
        for (const ajv of jtdAjvs) {
          const optional = ajv.compile({optionalProperties: {[name]: {type: "string"}}})
          assert.strictEqual(optional({}), true, name)
          assert.strictEqual(optional(own(name, 1)), false, name)
          const required = ajv.compile({properties: {[name]: {type: "string"}}})
          assert.strictEqual(required({}), false, name)
          assert.strictEqual(required.errors?.[0].instancePath, "", name)
          assert.strictEqual(required.errors[0].schemaPath, `/properties/${name}`, name)
          assert.strictEqual(required(own(name, "x")), true, name)
        }
      }
    })

    it("should read a JTD discriminator tag with these names only when own", () => {
      for (const name of names) {
        for (const ajv of jtdAjvs) {
          const validate = ajv.compile({discriminator: name, mapping: {a: {properties: {}}}})
          assert.strictEqual(validate({}), false, name)
          assert.strictEqual(validate.errors?.[0].instancePath, "", name)
          assert.strictEqual(validate.errors[0].params.tagValue, undefined, name)
          assert.strictEqual(validate(own(name, "a")), true, name)
        }
      }
    })

    function compileKeywords(schema: AnySchemaObject): AnyValidateFunction[] {
      return keywordAjvs.map((ajv) => ajv.compile(schema))
    }
  })

  function compile(schema: AnySchemaObject): AnyValidateFunction[] {
    return ajvs.map((ajv) => ajv.compile(schema))
  }
})
