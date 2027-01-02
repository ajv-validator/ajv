import _Ajv2020 from "../ajv2020"
import chai from "../chai"
chai.should()

describe('"if" without "then" and "else"', () => {
  const ajv = new _Ajv2020({strict: false})

  it("should add properties and items evaluated by a valid if", () => {
    const validateProps = ajv.compile({
      if: {patternProperties: {foo: {type: "string"}}},
      unevaluatedProperties: false,
    })
    validateProps({foo: "a"}).should.equal(true)
    validateProps({foo: 1}).should.equal(false)
    const validateItems = ajv.compile({if: {prefixItems: [{const: "a"}]}, unevaluatedItems: false})
    validateItems(["a"]).should.equal(true)
    validateItems(["b"]).should.equal(false)
  })

  it("should not affect validation where nothing reads evaluated properties and items", () => {
    const validate = ajv.compile({type: "array", items: {if: {prefixItems: [{const: "a"}]}}})
    validate([["a"], ["b"]]).should.equal(true)
  })
})
