import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject, CodeKeywordDefinition} from "../../dist/core"
import {Name} from "../../dist/compile/codegen"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

describe("evaluated properties and items of branches", function () {
  let ajvs: (AjvCore | AjvPack)[]
  let discriminatorAjvs: (AjvCore | AjvPack)[]
  let keywordAjvs: (AjvCore | AjvPack)[]

  this.timeout(10000)

  before(() => {
    const options = {allErrors: true, inlineRefs: false, code: {es5: true}}
    const merged: CodeKeywordDefinition = {
      keyword: "merged",
      schemaType: "object",
      code(cxt) {
        const valid = cxt.gen.name("valid")
        const schCxt = cxt.subschema({keyword: "merged"}, valid)
        cxt.mergeEvaluated(schCxt, Name)
        cxt.ok(valid)
      },
    }
    ajvs = withStandalone(getAjvInstances(_Ajv2020, options))
    discriminatorAjvs = withStandalone(getAjvInstances(_Ajv2020, options, {discriminator: true}))
    keywordAjvs = withStandalone(getAjvInstances(_Ajv2020, options, {keywords: [merged]}))
  })

  describe("patternProperties after branches", () => {
    it("should record properties when the anyOf branch with properties fails", () => {
      assertResults(
        {
          type: "object",
          anyOf: [{properties: {a: true}, required: ["a"]}, {minProperties: 1}],
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties when the oneOf branch with properties fails", () => {
      assertResults(
        {
          type: "object",
          oneOf: [{properties: {a: true}, required: ["a"]}, {required: ["x-1"]}],
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties when then is not applied", () => {
      assertResults(
        {
          type: "object",
          if: {required: ["a"]},
          then: {properties: {a: true}},
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{a: 1, "x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties when the schema dependency is not applied", () => {
      assertResults(
        {
          type: "object",
          dependencies: {a: {properties: {b: true}}},
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties after the anyOf branch that evaluated all properties", () => {
      assertResults(
        {
          type: "object",
          anyOf: [{additionalProperties: {type: "number"}}, {required: ["b"]}],
          patternProperties: {"^y-": true},
          unevaluatedProperties: false,
        },
        [
          [{"y-1": 1}, true],
          [{b: 1, "y-1": "s"}, false],
        ]
      )
    })
  })

  describe("unevaluatedProperties after branches", () => {
    it("should report properties evaluated by the failed anyOf branch", () => {
      assertResults(
        {
          anyOf: [
            {patternProperties: {"^x-": true}, dependentRequired: {"x-1": ["z"]}},
            {properties: {z: true}},
          ],
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, false],
          [{"x-1": 1, z: 1}, true],
        ]
      )
    })

    it("should report properties evaluated by the failed oneOf branch", () => {
      assertResults(
        {
          oneOf: [
            {
              properties: {z: true},
              patternProperties: {"^x-": true},
              dependentRequired: {"x-1": ["z"]},
            },
            {properties: {y: true}, required: ["y"]},
          ],
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1, y: 1}, false],
          [{"x-1": 1, z: 1}, true],
        ]
      )
    })
  })

  describe("unevaluatedItems after branches", () => {
    it("should accept all items after the anyOf branch that evaluated all items", () => {
      assertResults(
        {
          anyOf: [{items: {type: "string"}}, {prefixItems: [true]}],
          unevaluatedItems: false,
        },
        [
          [["a", "b"], true],
          [[1], true],
          [[1, 2], false],
        ]
      )
      assertResults(
        {
          anyOf: [{items: {type: "string"}}, true],
          unevaluatedItems: {type: "number"},
        },
        [
          [["a", "b"], true],
          [[1, 2], true],
          [["a", 1], false],
        ]
      )
    })

    it("should report all items when then is not applied", () => {
      assertResults(
        {
          if: {minItems: 2},
          then: {items: true},
          unevaluatedItems: false,
        },
        [
          [[1], false],
          [[1, 2], true],
        ]
      )
    })

    it("should add items of then to items of anyOf in if", () => {
      assertResults(
        {
          type: "array",
          if: {anyOf: [{prefixItems: [{const: 1}]}]},
          then: {prefixItems: [true, true]},
          unevaluatedItems: false,
        },
        [
          [[1, 2], true],
          [[1, 2, 3], false],
          [[2, 3], false],
        ]
      )
    })

    it("should add items of oneOf to items of anyOf", () => {
      assertResults(
        {
          anyOf: [{prefixItems: [true]}],
          oneOf: [{prefixItems: [true, true], minItems: 2}, {maxItems: 1}],
          unevaluatedItems: false,
        },
        [
          [[1], true],
          [[1, 2], true],
          [[1, 2, 3], false],
        ]
      )
    })

    it("should accept all items evaluated by allOf after anyOf", () => {
      assertResults(
        {
          anyOf: [{prefixItems: [{type: "number"}]}, {prefixItems: [{type: "string"}]}],
          allOf: [{items: true}],
          unevaluatedItems: false,
        },
        [
          [[1, 2, 3], true],
          [[true], false],
        ]
      )
    })

    it("should report items evaluated by the failed anyOf branch", () => {
      assertResults(
        {
          anyOf: [{anyOf: [{prefixItems: [true, true, true]}], minItems: 3}, true],
          unevaluatedItems: false,
        },
        [
          [[1], false],
          [[1, 2, 3], true],
          [[1, 2, 3, 4], false],
        ]
      )
    })
  })

  describe("branches applied to array items", () => {
    it("should report properties evaluated for an earlier item by an anyOf branch", () => {
      assertResults(
        {
          type: "array",
          items: {
            type: "object",
            anyOf: [
              {patternProperties: {"^x": true}, dependentRequired: {q: ["s"]}},
              {properties: {q: true, s: true}, required: ["q", "s"]},
              true,
            ],
            unevaluatedProperties: false,
          },
        },
        [
          [[{x1: 1, q: 1, s: 1}], true],
          [[{x1: 1, q: 1, s: 1}, {q: 1}], false],
        ]
      )
      assertResults(
        {
          type: "array",
          items: {
            anyOf: [
              {patternProperties: {"^x-": true}, dependentRequired: {"x-1": ["z"]}},
              {properties: {z: true}},
            ],
            unevaluatedProperties: false,
          },
        },
        [
          [[{"x-1": 1, z: 1}], true],
          [[{"x-1": 1, z: 1}, {"x-1": 1}], false],
        ]
      )
    })

    it("should report items evaluated for an earlier item by an anyOf branch", () => {
      assertResults(
        {
          type: "array",
          items: {
            anyOf: [{items: {type: "string"}}, {prefixItems: [true]}],
            unevaluatedItems: false,
          },
        },
        [
          [[["a"], [1]], true],
          [[["a"], [1, 2]], false],
        ]
      )
    })

    it("should report properties evaluated for an earlier item by a $ref branch", () => {
      assertResults(
        {
          type: "array",
          items: {type: "object", anyOf: [{$ref: "#/$defs/x"}, true], unevaluatedProperties: false},
          $defs: {
            x: {
              type: "object",
              properties: {a: true},
              patternProperties: {"^x": true},
              required: ["a"],
            },
          },
        },
        [
          [[{a: 1, x1: 1}], true],
          [[{a: 1, x1: 1}, {x1: 1}], false],
        ]
      )
    })

    it("should report properties evaluated for an earlier item by then", () => {
      const ifThen = {if: {required: ["t"]}, then: {properties: {t: true, a: true}}}
      assertResults(
        {type: "array", items: {type: "object", ...ifThen, unevaluatedProperties: false}},
        [
          [[{t: 1, a: 1}], true],
          [[{t: 1, a: 1}, {a: 1}], false],
        ]
      )
      assertResults(
        {
          type: "array",
          items: {
            type: "object",
            ...ifThen,
            else: {properties: {b: true}},
            unevaluatedProperties: false,
          },
        },
        [
          [[{t: 1, a: 1}, {b: 1}], true],
          [[{t: 1, a: 1}, {a: 1}], false],
        ]
      )
    })

    it("should report properties evaluated for an earlier item by a schema dependency", () => {
      for (const keyword of ["dependentSchemas", "dependencies"]) {
        assertResults(
          {
            type: "array",
            items: {
              type: "object",
              [keyword]: {d: {properties: {d: true, a: true}}},
              unevaluatedProperties: false,
            },
          },
          [
            [[{d: 1, a: 1}], true],
            [[{d: 1, a: 1}, {a: 1}], false],
          ]
        )
      }
    })

    it("should report properties evaluated for an earlier item by a discriminator branch", () => {
      assertResults(
        {
          type: "array",
          items: {
            type: "object",
            allOf: [
              {
                type: "object",
                discriminator: {propertyName: "kind"},
                required: ["kind"],
                oneOf: [
                  {properties: {kind: {const: "a"}, a: true}},
                  {properties: {kind: {const: "b"}, b: true}},
                ],
              },
            ],
            unevaluatedProperties: false,
          },
        },
        [
          [[{kind: "a"}, {kind: "b", b: 1}], true],
          [[{kind: "a"}, {kind: "b", a: 1}], false],
        ],
        discriminatorAjvs
      )
    })
  })

  describe("branches after evaluated properties", () => {
    it("should add properties of a branch with patternProperties to properties of $ref", () => {
      assertResults(
        {
          type: "object",
          $ref: "#/$defs/base",
          anyOf: [{patternProperties: {"^x-": true}}, {required: ["b"]}],
          unevaluatedProperties: false,
          $defs: {base: {properties: {p: true}}},
        },
        [
          [{p: 1, "x-1": 1}, true],
          [{p: 1, "x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should add properties of then with patternProperties to properties of allOf", () => {
      assertResults(
        {
          type: "object",
          allOf: [{properties: {p: true}}],
          if: {required: ["k"]},
          then: {properties: {k: true}, patternProperties: {"^x-": true}},
          unevaluatedProperties: false,
        },
        [
          [{p: 1, k: 1, "x-1": 1}, true],
          [{p: 1, k: 1, c: 1}, false],
        ]
      )
    })
  })

  describe("user-defined keywords", () => {
    it("should merge properties and items of a subschema into a new variable", () => {
      assertResults(
        {merged: {properties: {a: true}}, unevaluatedProperties: false},
        [
          [{a: 1}, true],
          [{a: 1, b: 1}, false],
        ],
        keywordAjvs
      )
      assertResults(
        {merged: {prefixItems: [true]}, unevaluatedItems: false},
        [
          [[1], true],
          [[1, 2], false],
        ],
        keywordAjvs
      )
    })
  })

  function assertResults(
    schema: AnySchemaObject,
    cases: [unknown, boolean][],
    instances = ajvs
  ): void {
    for (const ajv of instances) {
      const validate = ajv.compile(schema)
      for (const [data, valid] of cases) {
        assert.strictEqual(validate(data), valid, JSON.stringify(data))
      }
    }
  }
})
