import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {Options, AnySchemaObject, AnyValidateFunction} from "../../dist/core"
import _Ajv2020 from "../ajv2020"
import _AjvJTD from "../ajv_jtd"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

const names = [
  "constructor",
  "toString",
  "toLocaleString",
  "valueOf",
  "hasOwnProperty",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "__proto__",
  "__defineGetter__",
  "__defineSetter__",
  "__lookupGetter__",
  "__lookupSetter__",
]
const propertyNames = names.filter((name) => name !== "__proto__")
const own = (name: string, value: unknown): Record<string, unknown> => ({[name]: value})

describe("data properties named like Object.prototype members", function () {
  this.timeout(30000)

  it("should be required only when own", () => {
    for (const name of names) {
      for (const validate of compile({type: "object", required: ["a", name]}, {loopRequired: 1})) {
        assert.strictEqual(validate({a: 1}), false, name)
        assert.strictEqual(validate.errors?.[0].params.missingProperty, name)
        assert.strictEqual(validate({a: 1, ...own(name, 1)}), true, name)
      }
    }
  })

  it("should be validated by properties only when own", () => {
    for (const name of propertyNames) {
      const schema = {type: "object", properties: {[name]: {type: "number"}}}
      for (const validate of compile(schema)) {
        assert.strictEqual(validate({}), true, name)
        assert.strictEqual(validate(own(name, "x")), false, name)
        assert.strictEqual(validate(own(name, 1)), true, name)
      }
    }
  })

  it("should trigger dependentRequired and dependentSchemas only when own", () => {
    for (const name of names) {
      const schemas = [{dependentRequired: {[name]: ["a"]}}, {dependentSchemas: {[name]: false}}]
      for (const schema of schemas) {
        for (const validate of compile({type: "object", ...schema})) {
          assert.strictEqual(validate({}), true, name)
          assert.strictEqual(validate(own(name, 1)), false, name)
        }
      }
    }
  })

  it("should get defaults when not own", () => {
    for (const name of propertyNames) {
      const schema = {type: "object", properties: {[name]: {type: "string", default: "x"}}}
      for (const validate of compile(schema, {useDefaults: true})) {
        const data = {}
        assert.strictEqual(validate(data), true, name)
        assert.deepStrictEqual(Object.getOwnPropertyDescriptor(data, name)?.value, "x", name)
      }
    }
  })

  it("should not get a default for __proto__", () => {
    const schema = {type: "object", properties: {["__proto__"]: {type: "object", default: {}}}}
    for (const validate of compile(schema, {useDefaults: true})) {
      const data = Object.create(null)
      assert.strictEqual(validate(data), true)
      assert.strictEqual(Object.getOwnPropertyNames(data).length, 0)
      const plain = {}
      assert.strictEqual(validate(plain), true)
      assert.strictEqual(Object.getPrototypeOf(plain), Object.prototype)
    }
  })

  it("should be referenced by $data only when own", () => {
    for (const name of names) {
      const schema = {
        type: "object",
        properties: {a: {type: "number", maximum: {$data: `1/${name}`}}},
      }
      for (const validate of compile(schema, {$data: true})) {
        assert.strictEqual(validate({a: 5}), true, name)
        assert.strictEqual(validate({a: 5, ...own(name, 3)}), false, name)
        assert.strictEqual(validate({a: 5, ...own(name, 6)}), true, name)
      }
    }
  })

  it("should be JTD properties and optionalProperties only when own", () => {
    const ajvs = withStandalone(getAjvInstances(_AjvJTD, {allErrors: true, code: {es5: true}}))
    for (const name of propertyNames) {
      for (const ajv of ajvs) {
        const optional = ajv.compile({optionalProperties: {[name]: {type: "string"}}})
        assert.strictEqual(optional({}), true, name)
        assert.strictEqual(optional(own(name, 1)), false, name)
        const required = ajv.compile({properties: {[name]: {type: "string"}}})
        assert.strictEqual(required({}), false, name)
        assert.strictEqual(required.errors?.[0].instancePath, "", name)
        assert.strictEqual(required.errors[0].schemaPath, `/properties/${name}`, name)
        assert.strictEqual(required(own(name, "x")), true, name)
      }
    }
  })
})

const instances = new Map<string, (AjvCore | AjvPack)[]>()

function compile(schema: AnySchemaObject, opts: Options = {}): AnyValidateFunction[] {
  const key = JSON.stringify(opts)
  let ajvs = instances.get(key)
  if (!ajvs) {
    const options = {allErrors: true, ownProperties: true, code: {es5: true}}
    ajvs = withStandalone(getAjvInstances(_Ajv2020, options, opts))
    instances.set(key, ajvs)
  }
  return ajvs.map((ajv) => ajv.compile(schema))
}
