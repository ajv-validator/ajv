import _AjvJTD from "../ajv_jtd"
import chai from "../chai"
const {expect} = chai

describe("JTD compileParser with __proto__ key in JSON data", () => {
  it("should not replace object prototype with values schema", () => {
    const ajv = new _AjvJTD()
    const parse = ajv.compileParser({values: {}})
    const data = parse('{"__proto__": {"injected": true}, "name": "Alice"}') as Record<
      string,
      unknown
    >
    expect(data).to.have.own.property("name")
    expect(data.injected).to.equal(undefined)
    expect("injected" in data).to.equal(false)
  })

  it("should not replace object prototype with additionalProperties", () => {
    const ajv = new _AjvJTD()
    const parse = ajv.compileParser({
      properties: {name: {type: "string"}},
      additionalProperties: true,
    })
    const data = parse('{"name": "Alice", "__proto__": {"injected": true}}') as Record<
      string,
      unknown
    >
    expect(data).to.have.own.property("name")
    expect(data.injected).to.equal(undefined)
    expect("injected" in data).to.equal(false)
  })
})

describe("JTD compileParser with __proto__ key in schema properties", () => {
  it("should parse __proto__ as additional property", () => {
    const ajv = new _AjvJTD()
    const parse = ajv.compileParser(
      JSON.parse(`{
        "optionalProperties": {"__proto__": {"properties": {"a": {"type": "boolean"}}}},
        "additionalProperties": true
      }`)
    )
    const data = parse('{"__proto__": {"a": true}}') as Record<string, unknown>
    expect(Object.getOwnPropertyDescriptor(data, "__proto__")?.value).to.deep.equal({a: true})
    expect(Object.getPrototypeOf(data)).to.equal(Object.prototype)
    expect("a" in data).to.equal(false)
  })

  it("should not allow __proto__ without additionalProperties", () => {
    const ajv = new _AjvJTD()
    const parse = ajv.compileParser(
      JSON.parse('{"optionalProperties": {"__proto__": {"properties": {}}}}')
    )
    expect(parse('{"__proto__": {}}')).to.equal(undefined)
    expect(parse.message).to.equal("property __proto__ not allowed")
  })

  it("should not require __proto__", () => {
    const ajv = new _AjvJTD()
    const parse = ajv.compileParser(
      JSON.parse('{"properties": {"__proto__": {"type": "string"}, "name": {"type": "string"}}}')
    )
    expect(parse('{"name": "Alice"}')).to.deep.equal({name: "Alice"})
  })
})
