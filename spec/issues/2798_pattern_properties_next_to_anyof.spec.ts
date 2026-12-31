import _Ajv from "../ajv2020"
import * as assert from "assert"

describe("patternProperties next to anyOf (issue 2798)", () => {
  it("should not throw when a branch of anyOf fails", () => {
    const ajv = new _Ajv()
    const schema = {
      type: "object",
      patternProperties: { "^x-": { type: "string" } },
      anyOf: [
        { properties: { email: { type: "string" } }, required: ["email"] },
        { required: ["phone"] },
      ],
    }
    const validate = ajv.compile(schema)
    assert.strictEqual(validate({ phone: "555", "x-id": "1" }), true)
  })
})