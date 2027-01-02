import _Ajv from "../ajv"
import * as assert from "assert"

describe("protoProperties option", () => {
  it("should check names in Object.prototype at compilation as own by default", () => {
    Object.defineProperty(Object.prototype, "polyfilled", {value: 1, configurable: true})
    try {
      const validate = new _Ajv().compile({type: "object", required: ["toString", "polyfilled"]})
      assert.strictEqual(validate({}), false)
      assert.strictEqual(validate({toString: 1}), false)
      assert.strictEqual(validate.errors?.[0].params.missingProperty, "polyfilled")
      assert.strictEqual(validate({toString: 1, polyfilled: 1}), true)
    } finally {
      delete (Object.prototype as Record<string, unknown>).polyfilled
    }
  })

  it("should check exactly the names in the array as own", () => {
    const schema = {type: "object", required: ["toString", "constructor", "x"]}
    for (const loopRequired of [200, 1]) {
      const ajv = new _Ajv({protoProperties: ["toString", "x"], loopRequired})
      const validate = ajv.compile(schema)
      assert.strictEqual(validate({toString: 1, x: 1}), true)
      assert.strictEqual(validate(Object.assign(Object.create({x: 1}), {toString: 1})), false)
      assert.strictEqual(validate.errors?.[0].params.missingProperty, "x")
      assert.strictEqual(validate({x: 1}), false)
      assert.strictEqual(validate.errors[0].params.missingProperty, "toString")
    }
  })

  it("should treat inherited properties as present with an empty array", () => {
    const ajv = new _Ajv({protoProperties: []})
    assert.strictEqual(ajv.validate({type: "object", required: ["toString"]}, {}), true)
  })

  it("should have no effect with ownProperties", () => {
    const ajv = new _Ajv({ownProperties: true, protoProperties: []})
    assert.strictEqual(ajv.validate({type: "object", required: ["toString"]}, {}), false)
  })
})
