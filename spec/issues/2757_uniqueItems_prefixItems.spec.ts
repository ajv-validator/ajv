import _Ajv2020 from "../ajv2020"
import * as assert from "assert"

describe("issue #2757: uniqueItems with prefixItems", () => {
  it("should detect duplicate prefixItems when items has a different type", () => {
    const ajv = new _Ajv2020({strict: false})
    const validate = ajv.compile({
      type: "array",
      prefixItems: [{}, {}],
      items: {type: "boolean"},
      minItems: 2,
      uniqueItems: true,
    })
    assert.strictEqual(validate([1, 1]), false)
    assert.strictEqual(validate([1, 2]), true)
    assert.strictEqual(validate([false, false]), false)
    assert.strictEqual(validate([1, true]), true)
  })
})
