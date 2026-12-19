import _Ajv from "../ajv"
import chai from "../chai"
chai.should()

describe("getSchema with Object.prototype property names", () => {
  const protoProps = [
    "toString",
    "valueOf",
    "constructor",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toLocaleString",
    "__proto__",
  ]

  it("should return undefined instead of throwing for inherited property names", () => {
    const ajv = new _Ajv()

    for (const prop of protoProps) {
      ;(() => ajv.getSchema(prop)).should.not.throw()
      chai.expect(ajv.getSchema(prop)).to.equal(undefined)
    }
  })

  it("should report missing schema instead of throwing a TypeError for inherited names", () => {
    const ajv = new _Ajv()

    for (const prop of protoProps) {
      ;(() => ajv.validate(prop, {})).should.throw(/no schema with key or ref/)
    }
  })

  it("should not treat inherited properties as added schemas", () => {
    const ajv = new _Ajv()
    const schema = {type: "object", properties: {foo: {type: "string"}}}

    ajv.addSchema(schema, "__proto__")

    chai.expect(Object.getPrototypeOf(ajv.schemas)).to.equal(null)
    chai.expect(Object.getPrototypeOf(ajv.refs)).to.equal(null)
    chai.expect(Object.prototype.hasOwnProperty.call(ajv.schemas, "__proto__")).to.equal(true)
    const validate = ajv.getSchema("__proto__")
    chai.expect(validate).to.be.a("function")
    validate!({foo: "bar"}).should.equal(true)
    ajv.validate("__proto__", {foo: 1}).should.equal(false)
    chai.expect(ajv.getSchema("toString")).to.equal(undefined)
  })
})
