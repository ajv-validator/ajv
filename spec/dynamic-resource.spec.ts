import Ajv2020 from "./ajv2020"
import Ajv2019 from "./ajv2019"
import chai from "./chai"
import {withStandalone} from "./ajv_standalone"
import type {AnySchema} from "../lib/types"

chai.should()

describe("dynamic references in schema resources (#1745)", () => {
  for (const allErrors of [false, true]) {
    for (const es5 of [false, true]) {
      for (const inlineRefs of [false, 10]) {
        const options = {strict: false, allErrors, inlineRefs, code: {es5}}
        describe(JSON.stringify(options), () => {
          for (const keyword of ["$anchor", "$dynamicAnchor"]) {
            it(`resolves a nested ${keyword} without recursing into the caller`, () => {
              const ajv = new Ajv2020(options)
              const validate = ajv.compile({
                $dynamicRef: "#item",
                $defs: {item: {[keyword]: "item", type: "string"}},
              })
              validate("ok").should.equal(true)
              validate(42).should.equal(false)
            })
          }
          it("treats a JSON Pointer dynamic reference as a static reference", () => {
            const validate = new Ajv2020(options).compile({
              type: "array",
              items: {$dynamicRef: "#/$defs/item"},
              $defs: {item: {type: "string"}},
            })
            validate(["ok"]).should.equal(true)
            validate([42]).should.equal(false)
          })
          for (const anchor of ["toString", "constructor", "__proto__"]) {
            it(`resolves prototype-name anchor ${anchor} without object inheritance`, () => {
              const ajv = new Ajv2020({...options, addUsedSchema: false})
              const validate = ajv.compile({
                $id: "https://example.com/names",
                $dynamicRef: `#${anchor}`,
                $defs: {item: {$dynamicAnchor: anchor, type: "string"}},
              })
              validate("ok").should.equal(true)
              validate(42).should.equal(false)
            })
          }
          it("resolves absolute dynamic references through their static target", () => {
            const ajv = new Ajv2020(options)
            ajv.addSchema({$id: "https://example.com/item", $dynamicAnchor: "item", type: "string"})
            const validate = ajv.compile({
              type: "array",
              items: {$dynamicRef: "https://example.com/item#item"},
            })
            validate(["ok"]).should.equal(true)
            validate([42]).should.equal(false)
          })
          it("resolves recursive references against an embedded resource", () => {
            const validate = new Ajv2019(options).compile({
              $id: "https://example.com/outer",
              $ref: "inner",
              $defs: {
                inner: {
                  $id: "inner",
                  type: "object",
                  properties: {value: {type: "number"}, child: {$recursiveRef: "#"}},
                },
              },
            })
            validate({value: 1, child: {value: 2}}).should.equal(true)
            validate({value: 1, child: {value: "bad"}}).should.equal(false)
          })
        })
      }
    }
  }
})

describe("official dynamic and recursive reference cases without skips", () => {
  for (const [AjvClass, draft, file] of [
    [Ajv2020, "draft2020-12", "dynamicRef"],
    [Ajv2019, "draft2019-09", "recursiveRef"],
  ] as const) {
    const groups: {
      description: string
      schema: AnySchema
      tests: {description: string; data: unknown; valid: boolean}[]
    }[] = require(`./JSON-Schema-Test-Suite/tests/${draft}/${file}.json`)
    for (const allErrors of [false, true]) {
      for (const es5 of [false, true]) {
        for (const inlineRefs of [false, 10]) {
          for (const standalone of [false, true]) {
            for (const group of groups) {
              it(`${draft} ${JSON.stringify({allErrors, es5, inlineRefs, standalone})} ${
                group.description
              }`, () => {
                const base = new AjvClass({
                  strict: false,
                  allErrors,
                  inlineRefs,
                  code: {es5, source: standalone},
                })
                base.addSchema(require("./JSON-Schema-Test-Suite/remotes/tree.json"))
                base.addSchema(
                  require("./JSON-Schema-Test-Suite/remotes/extendible-dynamic-ref.json")
                )
                const ajv = standalone ? withStandalone([base])[1] : base
                const validate = ajv.compile(group.schema)
                for (const test of group.tests) {
                  validate(test.data).should.equal(test.valid, test.description)
                }
              })
            }
          }
        }
      }
    }
  }
})

describe("OpenAPI 3.1 dynamic schema override (#1745)", () => {
  for (const allErrors of [false, true]) {
    for (const es5 of [false, true]) {
      for (const inlineRefs of [false, 10]) {
        for (const standalone of [false, true]) {
          it(JSON.stringify({allErrors, es5, inlineRefs, standalone}), () => {
            const base = new Ajv2020({
              strict: false,
              validateFormats: false,
              allErrors,
              inlineRefs,
              code: {es5, source: standalone},
            })
            base.addMetaSchema(require("./fixtures/openapi31/meta.json"))
            base.addMetaSchema(require("./fixtures/openapi31/dialect.json"))
            base.addSchema(require("./fixtures/openapi31/schema.json"))
            const ajv = standalone ? withStandalone([base])[1] : base
            const validate = ajv.compile(require("./fixtures/openapi31/schema-base.json"))
            const example = require("./fixtures/openapi31/webhook.json")
            validate(example).should.equal(true)
            const invalid = JSON.parse(JSON.stringify(example))
            invalid.components.schemas.Pet.type = "not-a-schema-type"
            validate(invalid).should.equal(false)
            validate({...example, unexpected: true}).should.equal(false)
          })
        }
      }
    }
  }
})
