import _Ajv from "../ajv"
import chai from "../chai"
chai.should()

describe("issue #2541: minProperties/maxProperties with removeAdditional", () => {
  it("should count properties after removing additional properties", () => {
    const ajv = new _Ajv({removeAdditional: true})
    const validate = ajv.compile({
      type: "object",
      properties: {foo: {type: "string"}},
      additionalProperties: false,
      minProperties: 2,
    })

    const data = {foo: "foo", bar: "bar"}
    validate(data).should.equal(false)
    data.should.eql({foo: "foo"})
    validate.errors?.[0].keyword.should.equal("minProperties")
  })

  it("should pass maxProperties after removing additional properties", () => {
    const ajv = new _Ajv({removeAdditional: true})
    const validate = ajv.compile({
      type: "object",
      properties: {foo: {type: "string"}},
      additionalProperties: false,
      maxProperties: 1,
    })

    const data = {foo: "foo", bar: "bar"}
    validate(data).should.equal(true)
    data.should.eql({foo: "foo"})
  })

  it("should count properties after removeAdditional: 'all'", () => {
    const ajv = new _Ajv({removeAdditional: "all"})
    const validate = ajv.compile({
      type: "object",
      properties: {foo: {type: "string"}},
      minProperties: 2,
    })

    const data = {foo: "foo", bar: "bar"}
    validate(data).should.equal(false)
    data.should.eql({foo: "foo"})
  })

  it("should pass maxProperties after removeAdditional: 'failing'", () => {
    const ajv = new _Ajv({removeAdditional: "failing"})
    const validate = ajv.compile({
      type: "object",
      properties: {foo: {type: "number"}},
      additionalProperties: {type: "string"},
      maxProperties: 1,
    })

    const data = {foo: 1, bar: 2}
    validate(data).should.equal(true)
    data.should.eql({foo: 1})
  })

  it("should still count properties added by useDefaults", () => {
    const ajv = new _Ajv({useDefaults: true})
    const validate = ajv.compile({
      type: "object",
      properties: {
        foo: {type: "number", default: 1},
        bar: {type: "number", default: 2},
      },
      minProperties: 2,
      maxProperties: 2,
    })

    const data = {}
    validate(data).should.equal(true)
    data.should.eql({foo: 1, bar: 2})
  })
})
