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
