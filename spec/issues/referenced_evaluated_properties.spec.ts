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
    assertResults(
      {
        type: "object",
        properties: {a: true, child: {$ref: "#/$defs/c"}},
        $defs: {
          c: {
            type: "object",
            $ref: "#",
            if: {properties: {k: true}, required: ["k"]},
            then: {properties: {s: true}},
            unevaluatedProperties: false,
          },
        },
      },
      [
        [{child: {s: 1}}, false],
        [{child: {k: 1, s: 1}}, true],
        [{child: {s: 1}}, false],
      ]
    )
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

  function assertResults(schema: AnySchemaObject, cases: [unknown, boolean][]): void {
    for (const ajv of ajvs) {
      const validate = ajv.compile(schema)
      for (const [data, valid] of cases) {
        assert.strictEqual(validate(data), valid, JSON.stringify(data))
      }
    }
  }
})
