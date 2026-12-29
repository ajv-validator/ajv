import _Ajv2020 from "../ajv2020"
import _Ajv2019 from "../ajv2019"
import * as assert from "assert"

// https://github.com/ajv-validator/ajv/issues/2798
// patternProperties next to anyOf/oneOf/if threw
// "TypeError: Cannot set properties of undefined" when the branch that
// evaluates properties did not pass, because the evaluated-properties
// object is only created inside the passing branch.
describe("patternProperties with anyOf/oneOf/if (issue #2798)", () => {
  const patternProperties = {"^x-": {type: "string"}}
  const anyOf = [
    {properties: {email: {type: "string"}}, required: ["email"]},
    {required: ["phone"]},
  ]

  for (const [name, Ajv] of [
    ["2020-12", _Ajv2020],
    ["2019-09", _Ajv2019],
  ] as const) {
    describe(name, () => {
      it("anyOf: valid data matching the second branch", () => {
        const validate = new Ajv().compile({type: "object", patternProperties, anyOf})
        assert.strictEqual(validate({phone: "555", "x-id": "1"}), true)
        assert.strictEqual(validate({email: "e", "x-id": "1"}), true)
        assert.strictEqual(validate({phone: "555", "x-id": 1}), false)
        assert.strictEqual(validate({"x-id": "1"}), false)
      })

      it("oneOf: valid data matching the second branch", () => {
        const validate = new Ajv().compile({
          type: "object",
          patternProperties,
          oneOf: anyOf,
        })
        assert.strictEqual(validate({phone: "555", "x-id": "1"}), true)
        assert.strictEqual(validate({email: "e", "x-id": "1"}), true)
      })

      it("if/then: properties only in then, if does not match", () => {
        const validate = new Ajv().compile({
          type: "object",
          patternProperties,
          if: {properties: {a: {const: 1}}, required: ["a"]},
          then: {properties: {b: {type: "string"}}},
        })
        assert.strictEqual(validate({"x-id": "1"}), true)
        assert.strictEqual(validate({a: 1, b: "s", "x-id": "1"}), true)
        assert.strictEqual(validate({a: 1, b: 2, "x-id": "1"}), false)
      })

      it("unevaluatedProperties still sees pattern-matched properties as evaluated", () => {
        const validate = new Ajv().compile({
          type: "object",
          patternProperties,
          anyOf,
          unevaluatedProperties: false,
        })
        // "x-id" is evaluated by patternProperties, "email" by the first branch
        assert.strictEqual(validate({email: "e", "x-id": "1"}), true)
        // "phone" is not evaluated by any keyword (second branch only requires it)
        assert.strictEqual(validate({phone: "555", "x-id": "1"}), false)
        assert.ok(validate.errors)
        assert.strictEqual(validate.errors[0].keyword, "unevaluatedProperties")
        assert.deepStrictEqual(validate.errors[0].params, {unevaluatedProperty: "phone"})
      })
    })
  }
})
