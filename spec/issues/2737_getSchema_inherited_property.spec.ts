import _Ajv from "../ajv"
import _Ajv2020 from "../ajv2020"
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

    ajv.addSchema({$id: "constructor", type: "string"})
    ajv.validate("constructor", "bar").should.equal(true)
    ajv.validate("constructor", 1).should.equal(false)
    const validate = ajv.getSchema("__proto__")
    chai.expect(validate).to.be.a("function")
    validate!({foo: "bar"}).should.equal(true)
    ajv.validate("__proto__", {foo: 1}).should.equal(false)
    chai.expect(ajv.getSchema("toString")).to.equal(undefined)
  })
})

describe("$ref with Object.prototype property names", () => {
  const names = ["toString", "constructor", "hasOwnProperty", "__proto__"]

  it("should not resolve to Object.prototype members", () => {
    const ajv = new _Ajv()
    for (const name of names) {
      ;(() => ajv.compile({$ref: name})).should.throw(/can't resolve reference/)
    }
  })

  it("compileAsync should load schemas with such names", async () => {
    for (const name of names) {
      const ajv = new _Ajv({loadSchema: () => Promise.resolve({type: "string"})})
      const validate = await ajv.compileAsync({$ref: name})
      validate("a").should.equal(true)
      validate(1).should.equal(false)
    }
  })

  it("$dynamicRef should not resolve to Object.prototype members", () => {
    const ajv = new _Ajv2020()
    const validate = ajv.compile({
      type: "object",
      properties: {child: {$dynamicRef: "#toString"}},
    })
    validate({child: {}}).should.equal(true)
    validate({child: 1}).should.equal(false)
  })
})
