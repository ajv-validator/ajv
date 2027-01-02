import _Ajv from "../ajv"
import chai from "../chai"
chai.should()

describe("uniqueItems errors", () => {
  it("should report all indices once for each duplicate scalar group with allErrors", () => {
    const ajv = new _Ajv({allErrors: true})
    const validate = ajv.compile({type: "array", items: {type: "number"}, uniqueItems: true})

    validate([1, 1, 2, 3, 3, 3]).should.equal(false)
    validate.errors
      ?.map((error) => error.params)
      .should.deep.equal([{duplicates: [3, 4, 5]}, {duplicates: [0, 1]}])
  })

  it("should group deeply equal items in untyped arrays", () => {
    const ajv = new _Ajv({allErrors: true})
    const validate = ajv.compile({type: "array", uniqueItems: true})

    validate([{a: 1}, {b: 2}, {a: 1}, {b: 2}, {a: 1}]).should.equal(false)
    validate.errors
      ?.map((error) => error.params)
      .should.deep.equal([{duplicates: [0, 2, 4]}, {duplicates: [1, 3]}])
  })

  it("should preserve first-duplicate behavior without allErrors", () => {
    const ajv = new _Ajv()
    const validate = ajv.compile({type: "array", uniqueItems: true})

    validate([1, 1, 2, 2]).should.equal(false)
    validate.errors?.should.have.length(1)
    validate.errors?.[0].params.should.deep.equal({i: 3, j: 2})
  })
})
