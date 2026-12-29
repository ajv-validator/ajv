import _Ajv2020 from "../ajv2020"
import chai from "../chai"
const {expect} = chai

describe("$id in subschemas of draft-2019-09 and draft-2020-12 keywords", () => {
  it("should resolve $id in prefixItems", () => {
    const validate = new _Ajv2020().compile({
      $id: "https://example.com/root",
      type: "array",
      prefixItems: [{$id: "item", type: "string"}],
      items: {$ref: "item"},
    })
    expect(validate(["a", "b"])).to.equal(true)
    expect(validate(["a", 1])).to.equal(false)
  })

  it("should resolve $id in dependentSchemas under a keyword name", () => {
    const validate = new _Ajv2020().compile({
      $id: "https://example.com/root",
      type: "object",
      dependentSchemas: {default: {$id: "dep", required: ["x"]}},
      properties: {y: {$ref: "dep"}},
    })
    expect(validate({y: {x: 1}})).to.equal(true)
    expect(validate({y: {}})).to.equal(false)
  })
})
