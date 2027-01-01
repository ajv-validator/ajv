import _Ajv2020 from "../ajv2020"
import chai from "../chai"
const should = chai.should()

describe("empty enum", () => {
  const schema = {enum: []}

  it("should throw in strict mode", () => {
    should.throw(
      () => new _Ajv2020().compile(schema),
      /strict mode: enum must have non-empty array/
    )
  })

  it('should log a warning with strict: "log" and fail validation', () => {
    const warnings: unknown[] = []
    const logger = {log() {}, warn: (msg: unknown) => warnings.push(msg), error() {}}
    const validate = new _Ajv2020({strict: "log", logger}).compile(schema)
    warnings.should.eql(["strict mode: enum must have non-empty array"])
    validate(1).should.equal(false)
  })

  it("should fail validation of any data with strict: false", () => {
    for (const allErrors of [false, true]) {
      const validate = new _Ajv2020({strict: false, allErrors}).compile(schema)
      for (const data of [1, "a", null, [], {}]) {
        validate(data).should.equal(false)
        should.equal(validate.errors?.[0].keyword, "enum")
      }
    }
  })
})
