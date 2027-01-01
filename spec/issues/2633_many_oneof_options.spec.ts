import _Ajv from "../ajv"
import * as assert from "assert"

describe("oneOf with many options (issue #2633)", () => {
  const oneOf = Array.from({length: 2000}, (_, i) => ({const: i}))
  oneOf[1] = {const: 0}

  for (const opts of [{}, {allErrors: true}]) {
    const mode = opts.allErrors ? "allErrors" : "default options"
    it(`should validate 2000 options with ${mode}`, () => {
      const validate = new _Ajv(opts).compile({oneOf})

      assert.strictEqual(validate(-1), false)
      assert.strictEqual(validate.errors?.length, oneOf.length + 1)
      const error = validate.errors[oneOf.length]
      assert.strictEqual(error.keyword, "oneOf")
      assert.deepStrictEqual(error.params, {passingSchemas: null})

      assert.strictEqual(validate(0), false)
      // Checking any option after the second match would add a const error.
      assert.strictEqual(validate.errors.length, 1)
      assert.strictEqual(validate.errors[0].keyword, "oneOf")
      assert.deepStrictEqual(validate.errors[0].params, {passingSchemas: [0, 1]})

      assert.strictEqual(validate(1999), true)
      assert.strictEqual(validate.errors, null)
    })
  }
})
