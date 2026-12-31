import _Ajv2020 from "../ajv2020"
import chai from "../chai"
chai.should()

describe("issue #2798, patternProperties with anyOf", () => {
  it("should not throw when a later branch passes", () => {
    const ajv = new _Ajv2020()
    const validate = ajv.compile({
      type: "object",
      patternProperties: {"^x-": {type: "string"}},
      anyOf: [
        {properties: {email: {type: "string"}}, required: ["email"]},
        {required: ["phone"]},
      ],
    })
    validate({phone: "555", "x-id": "1"}).should.equal(true)
  })
})
