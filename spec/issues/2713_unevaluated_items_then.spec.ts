import _Ajv from "../ajv2020"
import {getStandalone} from "../ajv_standalone"
import * as assert from "assert"

describe("unevaluatedItems evaluated by if/then/else (issue #2713)", () => {
  const base = {
    type: "array",
    prefixItems: [{type: "string"}],
    unevaluatedItems: false,
  }

  it("does not reject items evaluated by unevaluatedItems: true in then", () => {
    const ajv = new _Ajv({strict: false})
    const validate = ajv.compile({
      ...base,
      if: {minItems: 1},
      then: {unevaluatedItems: true},
    })

    assert.strictEqual(validate(["1", 2]), true)
    assert.strictEqual(validate.errors, null)
  })

  it("does not reject items evaluated by items: true in then", () => {
    const ajv = new _Ajv({strict: false})
    const validate = ajv.compile({
      ...base,
      if: {minItems: 1},
      then: {items: true},
    })

    assert.strictEqual(validate(["1", 2]), true)
    assert.strictEqual(validate.errors, null)
  })

  it("does not reject items evaluated by unevaluatedItems: true in else", () => {
    const ajv = new _Ajv({strict: false})
    const validate = ajv.compile({
      ...base,
      if: {maxItems: 1},
      then: {minItems: 0},
      else: {unevaluatedItems: true},
    })

    assert.strictEqual(validate(["1", 2]), true)
    assert.strictEqual(validate.errors, null)
  })

  it("does not validate items evaluated by unevaluatedItems: true with an object schema", () => {
    const ajv = new _Ajv({strict: false})
    const validate = ajv.compile({
      ...base,
      unevaluatedItems: {type: "string"},
      if: {minItems: 1},
      then: {unevaluatedItems: true},
    })

    assert.strictEqual(validate(["1", 2]), true)
    assert.strictEqual(validate.errors, null)
  })

  it("works with a standalone validator", () => {
    const ajv = getStandalone(_Ajv, {strict: false})
    const validate = ajv.compile({
      ...base,
      if: {minItems: 1},
      then: {unevaluatedItems: true},
    })

    assert.strictEqual(validate(["1", 2]), true)
    assert.strictEqual(validate.errors, null)
  })

  it("still rejects unevaluated items when then does not apply", () => {
    const ajv = new _Ajv({strict: false})
    const validate = ajv.compile({
      ...base,
      if: {minItems: 3},
      then: {unevaluatedItems: true},
    })

    assert.strictEqual(validate(["1", 2]), false)
    assert.strictEqual(validate.errors?.[0].keyword, "unevaluatedItems")
  })
})
