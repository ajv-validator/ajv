import _Ajv2020 from "../ajv2020"
import chai from "../chai"
const should = chai.should()

describe("issue #2716: evaluated items/properties declared in unreachable code", () => {
  const ajv = new _Ajv2020({allErrors: true, strict: false})

  it("should not throw when evaluated items are declared in a branch that cannot run", () => {
    const validate = ajv.compile({
      if: {
        not: {},
        if: {},
        then: {type: "array", contains: false},
      },
      else: {type: "null"},
    })
    should.not.throw(() => validate({}))
    validate({}).should.equal(false)
    validate(null).should.equal(true)
  })

  it("should not throw when evaluated properties are declared in a branch that cannot run", () => {
    const validate = ajv.compile({
      if: {
        not: {},
        if: {},
        then: {properties: {a: {}}},
      },
      else: {type: "null"},
    })
    should.not.throw(() => validate({}))
    validate({}).should.equal(false)
    validate(null).should.equal(true)
  })
})
