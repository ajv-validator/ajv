import _Ajv from "../ajv"
import getAjvInstances from "../ajv_instances"
import options from "../ajv_options"
import * as assert from "assert"

describe("issue #2624: data objects with valueOf or toString data", () => {
  it("should be compared by uniqueItems, enum and const", () => {
    getAjvInstances(_Ajv, options).forEach((ajv) => {
      const validateUnique = ajv.compile({uniqueItems: true})
      assert.strictEqual(validateUnique([{toString: "x"}, {toString: "y"}]), true)
      assert.strictEqual(validateUnique([{toString: "x"}, {toString: "x"}]), false)
      assert.strictEqual(validateUnique([{valueOf: 0}, {valueOf: 0}]), false)

      const validateEnum = ajv.compile({enum: [{valueOf: 0}, {toString: null}]})
      assert.strictEqual(validateEnum({valueOf: 0}), true)
      assert.strictEqual(validateEnum({toString: null}), true)
      assert.strictEqual(validateEnum({valueOf: 1}), false)

      const validateConst = ajv.compile({const: {toString: "x"}})
      assert.strictEqual(validateConst({toString: "x"}), true)
      assert.strictEqual(validateConst({toString: "y"}), false)
    })
  })
})
