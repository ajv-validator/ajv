import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject} from "../../dist/core"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

describe("evaluated properties of a referenced schema", function () {
  let ajvs: (AjvCore | AjvPack)[]

  this.timeout(10000)

  before(() => {
    ajvs = withStandalone(
      getAjvInstances(_Ajv2020, {allErrors: true, inlineRefs: false, code: {es5: true}})
    )
  })

  it("should stay unchanged by validation after $ref to the schema being compiled", () => {
    const conditional = {
      if: {properties: {k: true}, required: ["k"]},
      then: {properties: {s: true}},
      unevaluatedProperties: false,
    }
    for (const c of [
      {type: "object", $ref: "#", ...conditional},
      {type: "object", anyOf: [{$ref: "#"}], ...conditional},
    ]) {
      assertResults(
        {type: "object", properties: {a: true, child: {$ref: "#/$defs/c"}}, $defs: {c}},
        [
          [{child: {s: 1}}, false],
          [{child: {k: 1, s: 1}}, true],
          [{child: {s: 1}}, false],
        ]
      )
    }
  })

  it("should stay unchanged by validation after $dynamicRef", () => {
    assertResults(
      {
        $id: "https://example.com/referenced-evaluated-properties",
        $dynamicAnchor: "meta",
        type: "object",
        properties: {
          a: true,
          c1: {$dynamicRef: "#meta", properties: {extra: true}},
          c2: {$dynamicRef: "#meta", unevaluatedProperties: false},
        },
      },
      [
        [{c2: {extra: 1}}, false],
        [{c1: {extra: 1}}, true],
        [{c2: {extra: 1}}, false],
      ]
    )
  })

  it("should stay unchanged by patternProperties, anyOf and allOf after $ref to the schema being compiled", () => {
    const schemas: AnySchemaObject[] = [
      {type: "object", $ref: "#", patternProperties: {"^x": true}, unevaluatedProperties: false},
      {
        type: "object",
        $ref: "#",
        anyOf: [{patternProperties: {"^x": true}}],
        unevaluatedProperties: false,
      },
      {
        type: "object",
        anyOf: [{$ref: "#"}],
        patternProperties: {"^x": true},
        unevaluatedProperties: false,
      },
      {type: "object", allOf: [{properties: {x: true}}, {$ref: "#"}], unevaluatedProperties: false},
    ]
    for (const p of schemas) {
      assertResults(
        {
          type: "object",
          properties: {a: true, c1: {$ref: "#/$defs/p"}, c2: {$ref: "#/$defs/q"}},
          $defs: {p, q: {type: "object", $ref: "#", unevaluatedProperties: false}},
        },
        [
          [{c2: {x: 1}}, false],
          [{c1: {x: 1}}, true],
          [{c2: {x: 1}}, false],
        ]
      )
    }
  })

  it("should be extended by patternProperties after $ref to a schema evaluating no or all properties", () => {
    const c = {
      type: "object",
      $ref: "#",
      patternProperties: {"^x-": true},
      unevaluatedProperties: false,
    }
    assertResults({type: ["array", "object"], items: {$ref: "#/$defs/c"}, $defs: {c}}, [
      [[{"x-1": 1}], true],
      [[{y: 1}], false],
    ])
    assertResults(
      {
        type: ["array", "object"],
        items: {$ref: "#/$defs/c"},
        additionalProperties: true,
        $defs: {c},
      },
      [[[{"x-1": 1, y: 1}], true]]
    )
  })

  it("should be extended by patternProperties after $ref to a compiled schema evaluating no or all properties", () => {
    const a = {required: ["a"], properties: {a: {$ref: "#/$defs/s"}}}
    const schema = (c: AnySchemaObject): AnySchemaObject => ({
      type: "object",
      $ref: "#/$defs/c",
      patternProperties: {"^x-": true},
      $defs: {c, s: {type: "string"}},
    })
    assertResults(schema({type: "object", anyOf: [a, {required: ["b"]}]}), [
      [{b: 1, "x-1": 1}, true],
    ])
    assertResults(
      schema({type: "object", anyOf: [{...a, additionalProperties: true}, {required: ["b"]}]}),
      [[{a: "s", "x-1": 1}, true]]
    )
  })

  function assertResults(schema: AnySchemaObject, cases: [unknown, boolean][]): void {
    for (const ajv of ajvs) {
      const validate = ajv.compile(schema)
      for (const [data, valid] of cases) {
        assert.strictEqual(validate(data), valid, JSON.stringify(data))
      }
    }
  }
})
