import _Ajv2020 from "../ajv2020"
import chai from "../chai"
chai.should()

describe("issue #2757, uniqueItems with prefixItems and items of different type", () => {
  it("should reject duplicate prefixItems items", () => {
    const ajv = new _Ajv2020({strict: false})
    const validate = ajv.compile({
      type: "array",
      prefixItems: [{}, {}],
      items: {type: "boolean"},
      minItems: 2,
      uniqueItems: true,
    })
    validate([1, 1]).should.equal(false)
  })
})
