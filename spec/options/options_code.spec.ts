import type Ajv from "../.."
import _Ajv from "../ajv"
import chai from "../chai"
const should = chai.should()

describe("code generation options", () => {
  describe("sourceCode", () => {
    describe("= true", () => {
      it("should add source.code property", () => {
        test(new _Ajv({code: {source: true}}))

        function test(ajv) {
          const validate = ajv.compile({type: "number"})
          validate.source.validateCode.should.be.a("string")
        }
      })
    })

    describe("= false and default", () => {
      it("should not add source property", () => {
        test(new _Ajv())
        test(new _Ajv({code: {source: false}}))

        function test(ajv: Ajv) {
          const validate = ajv.compile({type: "number"})
          should.not.exist(validate.source)
        }
      })
    })
  })

  describe("processCode", () => {
    it("should process generated code", () => {
      const ajv = new _Ajv()
      let validate = ajv.compile({type: "string"})
      // TODO re-enable this test when option to strip whitespace is added
      // validate.toString().split("\n").length.should.equal(1)
      const unprocessedLines = validate.toString().split("\n").length

      const beautify = require("js-beautify").js_beautify
      const ajvPC = new _Ajv({code: {process: beautify}})
      validate = ajvPC.compile({type: "string"})
      validate.toString().split("\n").length.should.be.above(unprocessedLines)
      validate("foo").should.equal(true)
      validate(1).should.equal(false)
    })
  })

  describe("sourceURL comment", () => {
    it("should contain the whole schema id", () => {
      test(new _Ajv({code: {source: true}}))
      test(new _Ajv({code: {source: true, es5: true}}))
      test(new _Ajv({code: {process: (code) => code}}))

      function test(ajv: Ajv): void {
        const validate = ajv.compile({$id: "https://example.com/*/x/*", type: "number"})
        validate.toString().should.include('/*# sourceURL="https://example.com/*\\/x/*" */')
        validate(1).should.equal(true)
        validate("1").should.equal(false)
      }
    })
  })

  describe("passContext option", () => {
    let ajv: Ajv, contexts: any[]

    beforeEach(() => {
      contexts = []
    })

    describe("= true", () => {
      it("should pass this value as context to user-defined keyword validation function", () => {
        const validate = getValidate(true)
        const self = {}
        validate.call(self, {})
        contexts.should.have.length(4)
        contexts.forEach((ctx) => ctx.should.equal(self))
      })
    })

    describe("= false", () => {
      it("should pass ajv instance as context to user-defined keyword validation function", () => {
        const validate = getValidate(false)
        const self = {}
        validate.call(self, {})
        contexts.should.have.length(4)
        contexts.forEach((ctx) => ctx.should.equal(ajv))
      })
    })

    function getValidate(passContext) {
      ajv = new _Ajv({passContext: passContext, inlineRefs: false})
      ajv.addKeyword({keyword: "testValidate", validate: storeContext})
      ajv.addKeyword({keyword: "testCompile", compile: compileTestValidate})

      const schema = {
        definitions: {
          test1: {
            testValidate: true,
            testCompile: true,
          },
          test2: {
            allOf: [{$ref: "#/definitions/test1"}],
          },
        },
        allOf: [{$ref: "#/definitions/test1"}, {$ref: "#/definitions/test2"}],
      }

      return ajv.compile(schema)
    }

    function storeContext(this: any) {
      contexts.push(this)
      return true
    }

    function compileTestValidate() {
      return storeContext
    }
  })

  describe("loopEnum option", () => {
    it("should use loop if more values than specified", () => {
      const ajv1 = new _Ajv()
      const ajv2 = new _Ajv({loopEnum: 2})
      test(ajv1, {enum: ["foo", "bar"]})
      test(ajv2, {enum: ["foo", "bar"]})
      test(ajv1, {enum: ["foo", "bar", "baz"]})
      test(ajv2, {enum: ["foo", "bar", "baz"]})

      function test(ajv, schema) {
        ajv.validate(schema, "foo").should.equal(true)
        ajv.validate(schema, "boo").should.equal(false)
        ajv.validate(schema, 1).should.equal(false)
      }
    })

    it("should support all scalar values", () => {
      const schema = {enum: ["foo", "1", 2, 0, true, null]}
      const options = [{}, {allErrors: true}, {code: {es5: true}}, {code: {optimize: false}}]
      options.forEach((opts) => {
        const validate = new _Ajv({...opts, loopEnum: 2}).compile(schema)
        const valid = ["foo", "1", 2, 0, -0, true, null]
        const invalid = ["bar", "2", 1, "0", false, "null", undefined, [], ["foo"], {}]
        valid.forEach((data) => validate(data).should.equal(true))
        invalid.forEach((data) => validate(data).should.equal(false))
      })
    })

    it("should use one Set for the same values", () => {
      const ajv = new _Ajv({loopEnum: 2, meta: false, validateSchema: false})
      const properties = {a: {enum: ["foo", "bar"]}, b: {enum: ["foo", "bar"]}}
      for (let i = 0; i < 3; i++) {
        const validate = ajv.compile({type: "object", properties})
        validate({a: "foo", b: "bar"}).should.equal(true)
        validate({a: "foo", b: "baz"}).should.equal(false)
      }
      ajv.scope.get().enumSet?.length.should.equal(1)
    })

    it("should not mix up values that look the same in JSON", () => {
      const ajv = new _Ajv({loopEnum: 2, validateSchema: false})
      ajv
        .compile({enum: [null, 1]})(NaN)
        .should.equal(false)
      ajv
        .compile({enum: [NaN, 1]})(NaN)
        .should.equal(true)
      ajv
        .compile({enum: [NaN, 1]})(null)
        .should.equal(false)
    })

    it("should use the current values when schema is compiled again", () => {
      const ajv = new _Ajv({loopEnum: 2})
      const values = ["foo", "bar"]
      ajv.compile({enum: values})("baz").should.equal(false)
      values.push("baz")
      ajv.compile({enum: values})("baz").should.equal(true)
    })
  })
})
