import _Ajv2020 from "./ajv2020"
import getAjvInstances from "./ajv_instances"
import options from "./ajv_options"
import * as assert from "assert"

describe("unevaluatedItems with contains", () => {
  const ajvs = getAjvInstances(_Ajv2020, options, {strict: false})

  const cases: [object, unknown, boolean][] = [
    // only the items matching "contains" are evaluated (#2720)
    [{contains: {type: "number"}, unevaluatedItems: false}, [1, "a"], false],
    [{contains: {type: "number"}, unevaluatedItems: false}, [1, 2], true],
    [{contains: {}, unevaluatedItems: false}, [1], true],
    [{contains: {type: "number"}, minContains: 0, unevaluatedItems: false}, [1], true],
    [{contains: {type: "number"}, minContains: 0, unevaluatedItems: false}, ["a"], false],
    [{contains: {type: "number"}, maxContains: 1, unevaluatedItems: false}, [1, 2], false],
    [{prefixItems: [true], contains: {type: "string"}, unevaluatedItems: false}, [1, "foo"], true],
    [
      {prefixItems: [true], contains: {type: "string"}, unevaluatedItems: false},
      [1, 2, "foo"],
      false,
    ],
    [
      {
        allOf: [{contains: {multipleOf: 2}}, {contains: {multipleOf: 3}}],
        unevaluatedItems: {multipleOf: 5},
      },
      [2, 3, 4, 5, 6],
      true,
    ],
    [
      {
        allOf: [{contains: {multipleOf: 2}}, {contains: {multipleOf: 3}}],
        unevaluatedItems: {multipleOf: 5},
      },
      [2, 3, 4, 7, 8],
      false,
    ],
  ]

  for (const [schema, data, valid] of cases) {
    it(`${JSON.stringify(data)} is ${valid ? "valid" : "invalid"}`, () => {
      for (const ajv of ajvs) {
        const validate = ajv.compile(schema)
        assert.strictEqual(validate(data), valid)
      }
    })
  }
})

describe("annotations of a failing if without then and else", () => {
  const ajvs = getAjvInstances(_Ajv2020, options, {strict: false})
  const object = {
    type: "object",
    properties: {id: {type: "integer"}},
    if: {properties: {kind: {const: "file"}, path: {type: "string"}}},
    unevaluatedProperties: false,
  }
  const array = {type: "array", if: {items: {type: "number"}}, unevaluatedItems: false}

  const cases: [string, object, unknown, boolean][] = [
    ["if passes, object", object, {id: 1, kind: "file", path: "/a"}, true],
    ["if fails, object", object, {id: 1, kind: "dir", path: "/a"}, false],
    ["if passes, array", array, [1, 2], true],
    ["if fails, array", array, [1, "a"], false],
    [
      "if fails, patternProperties",
      {...object, patternProperties: {"^x-": {type: "string"}}},
      {id: 1, kind: "dir", "x-a": "b"},
      false,
    ],
  ]

  for (const [name, schema, data, valid] of cases) {
    it(`${name}: ${valid ? "valid" : "invalid"}`, () => {
      for (const ajv of ajvs) {
        const validate = ajv.compile(schema)
        assert.strictEqual(validate(data), valid)
      }
    })
  }
})
