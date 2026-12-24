import _Ajv2020 from "../ajv2020"
import type Ajv2020 from "../../dist/2020"
import * as assert from "assert"

describe("uniqueItems with prefixItems and items of scalar type (issue #2757)", () => {
  let ajv: Ajv2020

  beforeEach(() => {
    ajv = new _Ajv2020({strictTuples: false})
  })

  it("should find duplicates in prefixItems", () => {
    const validate = ajv.compile({
      type: "array",
      prefixItems: [{}, {}],
      items: {type: "boolean"},
      uniqueItems: true,
    })
    assert.strictEqual(validate([1, 2, true, false]), true)
    assert.strictEqual(validate([1, 1]), false)
    assert.strictEqual(validate([{a: 1}, {a: 1}, true]), false)
    assert.strictEqual(validate([1, 2, true, true]), false)
  })

  it("should find an item equal to one of prefixItems", () => {
    const validate = ajv.compile({
      type: "array",
      prefixItems: [{}],
      items: {type: "boolean"},
      uniqueItems: true,
    })
    assert.strictEqual(validate([true, false]), true)
    assert.strictEqual(validate([true, true]), false)
  })

  it("should still find duplicates without prefixItems", () => {
    const validate = ajv.compile({type: "array", items: {type: "number"}, uniqueItems: true})
    assert.strictEqual(validate([1, 2]), true)
    assert.strictEqual(validate([1, 1]), false)
  })
})
