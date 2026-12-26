import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject, AnyValidateFunction} from "../../dist/core"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

const names = Object.getOwnPropertyNames(Object.prototype)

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

    it("should treat them as evaluated by properties, apart from ignored __proto__, also after $ref", () => {
      for (const name of names.filter((n) => n !== "__proto__")) {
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

  function compile(schema: AnySchemaObject): AnyValidateFunction[] {
    return ajvs.map((ajv) => ajv.compile(schema))
  }
})
