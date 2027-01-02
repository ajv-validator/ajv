import type Ajv from "../.."
import _Ajv from "../ajv"
import _Ajv2020 from "../ajv2020"
import chai from "../chai"
const should = chai.should()

const DATE_FORMAT = /^\d\d\d\d-[0-1]\d-[0-3]\d$/

describe("validation options", () => {
  describe("format", () => {
    it("should not validate formats if option format == false", () => {
      const ajv = new _Ajv({formats: {date: DATE_FORMAT}}),
        ajvFF = new _Ajv({formats: {date: DATE_FORMAT}, validateFormats: false})

      const schema = {type: "string", format: "date"}
      const invalideDateTime = "06/19/1963" // expects hyphens

      ajv.validate(schema, invalideDateTime).should.equal(false)
      ajvFF.validate(schema, invalideDateTime).should.equal(true)
    })
  })

  describe("formats", () => {
    it("should add formats from options", () => {
      const ajv = new _Ajv({
        allowUnionTypes: true,
        formats: {
          identifier: /^[a-z_$][a-z0-9_$]*$/i,
        },
      })

      const validate = ajv.compile({
        type: ["string", "number"],
        format: "identifier",
      })

      validate("Abc1").should.equal(true)
      validate("foo bar").should.equal(false)
      validate("123").should.equal(false)
      validate(123).should.equal(true)
    })

    it("should not add formats with undefined value from options", () => {
      const ajv = new _Ajv({formats: {identifier: undefined}})
      should.not.exist(ajv.formats.identifier)
      should.throw(() => ajv.compile({format: "identifier"}), /unknown format "identifier"/)
    })
  })

  describe("keywords", () => {
    it("should add keywords from options", () => {
      const ajv = new _Ajv({
        allowUnionTypes: true,
        keywords: [
          {
            keyword: "identifier",
            type: "string",
            validate: function (_schema, data) {
              return /^[a-z_$][a-z0-9_$]*$/i.test(data)
            },
          },
        ],
      })

      testKeyword(ajv)
    })

    it("should support old keywords option as map", () => {
      const ajv = new _Ajv({
        allowUnionTypes: true,
        keywords: {
          //@ts-expect-error
          identifier: {
            type: "string",
            schema: false,
            validate: function (data: string) {
              return /^[a-z_$][a-z0-9_$]*$/i.test(data)
            },
          },
        },
        logger: false,
      })

      testKeyword(ajv)
    })

    it("should support old keywords option as map with keyword in definition", () => {
      const ajv = new _Ajv({
        allowUnionTypes: true,
        keywords: {
          //@ts-expect-error
          identifier: {
            keyword: "identifier",
            type: "string",
            schema: false,
            validate: (data: string) => /^[a-z_$][a-z0-9_$]*$/i.test(data),
          },
        },
        logger: false,
      })

      testKeyword(ajv)
    })

    function testKeyword(ajv: Ajv) {
      const validate = ajv.compile({
        type: ["string", "number"],
        identifier: true,
      })

      validate("Abc1").should.equal(true)
      validate("foo bar").should.equal(false)
      validate("123").should.equal(false)
      validate(123).should.equal(true)
    }
  })

  describe("unicode", () => {
    it("should use String.prototype.length with deprecated unicode option == false", () => {
      const ajvUnicode = new _Ajv()
      testUnicode(new _Ajv({unicode: false, logger: false}))
      testUnicode(new _Ajv({unicode: false, allErrors: true, logger: false}))

      function testUnicode(ajv: Ajv) {
        let validateWithUnicode = ajvUnicode.compile({type: "string", minLength: 2})
        let validate = ajv.compile({type: "string", minLength: 2})

        validateWithUnicode("😀").should.equal(false)
        validate("😀").should.equal(true)

        validateWithUnicode = ajvUnicode.compile({type: "string", maxLength: 1})
        validate = ajv.compile({type: "string", maxLength: 1})

        validateWithUnicode("😀").should.equal(true)
        validate("😀").should.equal(false)
      }
    })

    it("should count a high surrogate without a low surrogate as one character", () => {
      const ajv = new _Ajv()
      ajv.compile({type: "string", maxLength: 1})("\uD800a").should.equal(false)
      ajv.compile({type: "string", maxLength: 2})("\uD800a").should.equal(true)
    })
  })

  describe("$data", () => {
    it("should support $data references in Ajv2020", () => {
      const validate = new _Ajv2020({$data: true}).compile({
        properties: {a: {type: "number"}, b: {maximum: {$data: "1/a"}}},
      })
      validate({a: 2, b: 1}).should.equal(true)
      validate({a: 1, b: 2}).should.equal(false)
    })

    it("should throw on invalid $data pointers with validateSchema: false", () => {
      const ajv = new _Ajv({$data: true, validateSchema: false})
      should.throw(() => ajv.compile({const: {$data: "/a~2"}}), /Invalid JSON-pointer: \/a~2/)
      should.throw(() => ajv.compile({const: {$data: "x"}}), /Invalid JSON-pointer: x/)
    })

    it("should throw on $data pointers above the root", () => {
      const ajv = new _Ajv({$data: true})
      should.throw(
        () => ajv.compile({const: {$data: "1#"}}),
        /Cannot access property\/index 1 levels up, current level is 0/
      )
      should.throw(
        () => ajv.compile({properties: {b: {const: {$data: "2/a"}}}}),
        /Cannot access data 2 levels up, current level is 1/
      )
    })
  })

  describe("multipleOfPrecision", () => {
    it("should allow for some deviation from 0 when validating multipleOf with value < 1", () => {
      test(new _Ajv({multipleOfPrecision: 7}))
      test(new _Ajv({multipleOfPrecision: 7, allErrors: true}))

      function test(ajv) {
        let schema = {type: "number", multipleOf: 0.01}
        let validate = ajv.compile(schema)

        validate(4.18).should.equal(true)
        validate(4.181).should.equal(false)

        schema = {type: "number", multipleOf: 0.0000001}
        validate = ajv.compile(schema)

        validate(53.198098).should.equal(true)
        validate(53.1980981).should.equal(true)
        validate(53.19809811).should.equal(false)
      }
    })
  })
})
