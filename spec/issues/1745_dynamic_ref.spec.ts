import type AjvCore from "../../dist/core"
import type {AnyValidateFunction} from "../../dist/core"
import _Ajv2019 from "../ajv2019"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import options from "../ajv_options"
import standaloneCode from "../../dist/standalone"
import * as requireFromString from "require-from-string"
import {importFromStringSync} from "module-from-string"
import * as assert from "assert"
import * as uriJs from "uri-js"

describe("issue #1745: $dynamicAnchor and $recursiveAnchor in any schema location", () => {
  function get2020Instances(): AjvCore[] {
    return [
      ...getAjvInstances(_Ajv2020, options, {strict: false}),
      new _Ajv2020({allErrors: false, strict: false}),
    ]
  }

  describe("essential-randomness minimal repros", () => {
    it("should resolve $dynamicRef to non-root $dynamicAnchor in $defs with unevaluatedProperties", () => {
      const schema = {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          schema: {$dynamicRef: "#meta"},
        },
        unevaluatedProperties: false,
        $defs: {
          schema: {
            $dynamicAnchor: "meta",
            type: ["object", "boolean"],
          },
        },
      }

      for (const ajv of get2020Instances()) {
        const validate = ajv.compile(schema)
        assert.strictEqual(validate({schema: {type: "string"}}), true)
        assert.strictEqual(validate({schema: true}), true)
        assert.strictEqual(validate({schema: "not-a-schema"}), false)
        assert.strictEqual(validate({schema: {type: "string"}, extra: 1}), false)
      }
    })

    it("should resolve $ref and $dynamicRef to embedded $id resource with $dynamicAnchor", () => {
      const schemaWithDefs = {
        $id: "https://foo",
        type: "object",
        properties: {
          a: {$ref: "bar#baz"},
          b: {$ref: "bar"},
        },
        $defs: {
          sub: {
            $id: "bar",
            $dynamicAnchor: "baz",
            type: "object",
            properties: {
              value: {type: "string"},
              nested: {$dynamicRef: "#baz"},
            },
            required: ["value"],
            additionalProperties: false,
          },
        },
      }

      const schemaWithDefinitions = {
        $id: "https://foo",
        type: "object",
        properties: {
          a: {$ref: "bar#baz"},
        },
        definitions: {
          sub: {
            $id: "bar",
            $dynamicAnchor: "baz",
            type: "string",
          },
        },
      }

      for (const ajv of get2020Instances()) {
        const v1 = ajv.compile(schemaWithDefs)
        assert.strictEqual(v1({a: {value: "ok"}}), true)
        assert.strictEqual(v1({a: {value: "ok", nested: {value: "deep"}}}), true)
        assert.strictEqual(v1({b: {value: "ok", nested: {value: "deep"}}}), true)
        assert.strictEqual(v1({a: {value: 123}}), false)
        assert.strictEqual(v1({a: {value: "ok", nested: {value: 123}}}), false)
        assert.strictEqual(v1({a: {value: "ok", extra: true}}), false)

        const ajv2 = new _Ajv2020({strict: false})
        const v2 = ajv2.compile(schemaWithDefinitions)
        assert.strictEqual(v2({a: "hello"}), true)
        assert.strictEqual(v2({a: 42}), false)
      }
    })
  })

  describe("OpenAPI 3.1 dialect and schema repro", () => {
    it("should resolve outer $defs $dynamicAnchor across OAS 3.1 dialect and 2020-12 meta-schema", () => {
      const oasDialectBase = {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        $id: "https://spec.openapis.org/oas/3.1/dialect/base",
        $dynamicAnchor: "meta",
        allOf: [{$ref: "https://json-schema.org/draft/2020-12/schema"}],
        properties: {
          discriminator: {
            type: "object",
            properties: {propertyName: {type: "string"}},
            required: ["propertyName"],
          },
          example: true,
        },
      }

      const oasSchema = {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        $id: "https://spec.openapis.org/oas/3.1/schema/2022-10-07",
        type: "object",
        required: ["openapi"],
        properties: {
          openapi: {type: "string"},
          webhooks: {
            type: "object",
            additionalProperties: {$ref: "#/$defs/path-item"},
          },
          components: {$ref: "#/$defs/components"},
        },
        unevaluatedProperties: false,
        $defs: {
          "path-item": {
            type: "object",
            properties: {
              post: {$ref: "#/$defs/operation"},
            },
            unevaluatedProperties: false,
          },
          operation: {
            type: "object",
            properties: {
              requestBody: {$ref: "#/$defs/request-body"},
            },
            unevaluatedProperties: false,
          },
          "request-body": {
            type: "object",
            properties: {
              content: {
                type: "object",
                additionalProperties: {$ref: "#/$defs/media-type"},
              },
            },
            unevaluatedProperties: false,
          },
          "media-type": {
            type: "object",
            properties: {
              schema: {$dynamicRef: "#meta"},
            },
            unevaluatedProperties: false,
          },
          components: {
            type: "object",
            properties: {
              schemas: {
                type: "object",
                additionalProperties: {$dynamicRef: "#meta"},
              },
            },
            unevaluatedProperties: false,
          },
          schema: {
            $dynamicAnchor: "meta",
            $ref: "https://spec.openapis.org/oas/3.1/dialect/base",
            properties: {
              "x-custom": {type: "string"},
            },
            unevaluatedProperties: false,
          },
        },
      }

      const validDoc = {
        openapi: "3.1.0",
        webhooks: {
          newPet: {
            post: {
              requestBody: {
                content: {
                  "application/json": {
                    schema: {
                      type: "object",
                      "x-custom": "allowed",
                      properties: {
                        pet: {
                          type: "object",
                          example: {id: 1},
                          "x-custom": "nested-allowed",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            Pet: {
              type: "object",
              discriminator: {propertyName: "petType"},
              properties: {
                name: {type: "string", example: "Fluffy"},
              },
            },
          },
        },
      }

      const invalidNestedDoc = {
        openapi: "3.1.0",
        components: {
          schemas: {
            Pet: {
              type: "object",
              properties: {
                name: {type: "string", unknownOasKeyword: true},
              },
            },
          },
        },
      }

      const invalidDiscriminatorDoc = {
        openapi: "3.1.0",
        components: {
          schemas: {
            Pet: {
              type: "object",
              properties: {
                nested: {
                  type: "object",
                  discriminator: {propertyName: 123},
                },
              },
            },
          },
        },
      }

      for (const ajv of get2020Instances()) {
        ajv.addMetaSchema(oasDialectBase)
        const validate = ajv.compile(oasSchema)
        assert.strictEqual(validate(validDoc), true)
        assert.strictEqual(validate(invalidNestedDoc), false)
        assert.strictEqual(validate(invalidDiscriminatorDoc), false)
      }
    })
  })

  describe("jamesbroadhead RangeError and static fallback repros", () => {
    it("should resolve root $dynamicRef to non-root $dynamicAnchor without RangeError", () => {
      const schema = {
        $dynamicRef: "#a",
        $defs: {d: {$dynamicAnchor: "a", type: "string"}},
      }
      for (const ajv of get2020Instances()) {
        const validate = ajv.compile(schema)
        assert.strictEqual(validate("x"), true)
        assert.strictEqual(validate(1), false)
      }
    })

    it("should treat root $dynamicRef targeting plain $anchor as $ref without RangeError", () => {
      const schema = {
        $dynamicRef: "#a",
        $defs: {d: {$anchor: "a", type: "string"}},
      }
      for (const ajv of get2020Instances()) {
        const validate = ajv.compile(schema)
        assert.strictEqual(validate("x"), true)
        assert.strictEqual(validate(1), false)
      }
    })

    it("should treat $dynamicRef with JSON pointer as static $ref", () => {
      const schema = {
        type: "array",
        items: {$dynamicRef: "#/$defs/d"},
        $defs: {d: {type: "string"}},
      }
      const schemaEvenWithDynamicAnchor = {
        type: "array",
        items: {$dynamicRef: "#/$defs/d"},
        $defs: {d: {$dynamicAnchor: "d", type: "string"}},
      }
      for (const ajv of get2020Instances()) {
        const v1 = ajv.compile(schema)
        assert.strictEqual(v1(["x"]), true)
        assert.strictEqual(v1([1]), false)

        const v2 = ajv.compile(schemaEvenWithDynamicAnchor)
        assert.strictEqual(v2(["x"]), true)
        assert.strictEqual(v2([1]), false)
      }
    })

    it("should handle standalone $dynamicRef compiled before and after extension", () => {
      const base = {
        $id: "https://example.com/base",
        type: "array",
        items: {$dynamicRef: "#item"},
        $defs: {
          item: {$dynamicAnchor: "item", type: "string"},
        },
      }
      const extended = {
        $id: "https://example.com/extended",
        $ref: "https://example.com/base",
        $defs: {
          item: {$dynamicAnchor: "item", type: "string", minLength: 2},
        },
      }
      const unbookended = {
        $id: "https://example.com/unbookended",
        type: "array",
        items: {$dynamicRef: "#item"},
        $defs: {
          item: {$anchor: "item", type: "string"},
        },
      }
      const outerNotExtending = {
        $id: "https://example.com/outer-unbookended",
        $ref: "https://example.com/unbookended",
        $defs: {
          item: {$dynamicAnchor: "item", type: "string", minLength: 5},
        },
      }

      for (const ajv of get2020Instances()) {
        const validateBase = ajv.compile(base)
        assert.strictEqual(validateBase(["a"]), true)
        assert.strictEqual(validateBase([1]), false)

        const validateExtended = ajv.compile(extended)
        assert.strictEqual(validateExtended(["a"]), false)
        assert.strictEqual(validateExtended(["ab"]), true)
        assert.strictEqual(validateBase(["a"]), true)

        const validateUnbookended = ajv.compile(unbookended)
        assert.strictEqual(validateUnbookended(["a"]), true)
        const validateOuter = ajv.compile(outerNotExtending)
        assert.strictEqual(validateOuter(["a"]), true)
      }
    })
  })

  describe("dynamic scope isolation and allOf ordering", () => {
    it("should isolate dynamic scopes across active if/then/else resources", () => {
      const schema = {
        $id: "https://example.com/if-scope/main",
        if: {
          $id: "first_scope",
          $ref: "start",
          $defs: {
            thingy: {$dynamicAnchor: "thingy", type: "number"},
          },
        },
        then: {
          $id: "second_scope",
          $ref: "start",
          $defs: {
            thingy: {$dynamicAnchor: "thingy", type: "string"},
          },
        },
        else: {
          $ref: "start",
        },
        $defs: {
          start: {$id: "start", $dynamicRef: "inner_scope#thingy"},
          thingy: {$id: "inner_scope", $dynamicAnchor: "thingy", type: "boolean"},
        },
      }

      for (const ajv of get2020Instances()) {
        const validate = ajv.compile(schema)
        // number passes `if` (first_scope#thingy: number), enters `then` (second_scope#thingy: string) -> fails
        assert.strictEqual(validate(42), false)
        // string fails `if` (first_scope#thingy: number), enters `else` (no outer thingy -> inner_scope#thingy: boolean) -> fails
        assert.strictEqual(validate("abc"), false)
        // boolean fails `if`, enters `else`, matches inner_scope#thingy: boolean -> passes (proves first_scope did not leak)
        assert.strictEqual(validate(true), true)
      }
    })

    it("should isolate dynamic scopes across anyOf branches", () => {
      const schema = {
        $id: "https://example.com/anyof-scope/main",
        anyOf: [
          {
            $id: "branch_one",
            $defs: {
              x: {$dynamicAnchor: "x", type: "number"},
            },
            $ref: "target",
            const: 999,
          },
          {
            $id: "branch_two",
            $ref: "target",
          },
        ],
        $defs: {
          target: {
            $id: "target",
            $dynamicRef: "default_x#x",
          },
          default_x: {
            $id: "default_x",
            $dynamicAnchor: "x",
            type: "string",
          },
        },
      }

      for (const ajv of get2020Instances()) {
        const validate = ajv.compile(schema)
        // branch_one registers x: number, matches 1 as number, fails const: 999 -> must NOT leak x: number into branch_two
        assert.strictEqual(validate(1), false)
        assert.strictEqual(validate("ok"), true)
        assert.strictEqual(validate(999), true)
      }
    })

    it("should resolve $dynamicAnchor independently of allOf subschema ordering", () => {
      const defsFirst = {
        $id: "https://example.com/allof-defs-first/root",
        allOf: [
          {$defs: {item: {$dynamicAnchor: "item", type: "string", minLength: 2}}},
          {$ref: "base"},
        ],
        $defs: {
          base: {
            $id: "base",
            type: "array",
            items: {$dynamicRef: "#item"},
            $defs: {item: {$dynamicAnchor: "item"}},
          },
        },
      }

      const refFirst = {
        $id: "https://example.com/allof-ref-first/root",
        allOf: [
          {$ref: "base"},
          {$defs: {item: {$dynamicAnchor: "item", type: "string", minLength: 2}}},
        ],
        $defs: {
          base: {
            $id: "base",
            type: "array",
            items: {$dynamicRef: "#item"},
            $defs: {item: {$dynamicAnchor: "item"}},
          },
        },
      }

      for (const s of [defsFirst, refFirst]) {
        for (const ajv of get2020Instances()) {
          const validate = ajv.compile(s)
          assert.strictEqual(validate(["ab"]), true)
          assert.strictEqual(validate(["a"]), false)
        }
      }
    })
  })

  describe("standaloneCode (CJS & ESM) with $dynamicAnchor/$dynamicRef", () => {
    const baseSchema = {
      $id: "https://example.com/standalone/base",
      type: "object",
      properties: {
        nodes: {
          type: "array",
          items: {$dynamicRef: "#node"},
        },
      },
      $defs: {
        node: {
          $dynamicAnchor: "node",
          type: "object",
        },
      },
    }

    const extSchema = {
      $id: "https://example.com/standalone/ext",
      $ref: "https://example.com/standalone/base",
      $defs: {
        node: {
          $dynamicAnchor: "node",
          type: "object",
          required: ["id"],
          properties: {
            id: {type: "integer"},
            child: {$dynamicRef: "#node"},
          },
          unevaluatedProperties: false,
        },
      },
    }

    it("should generate working CJS and ESM standalone code for extended dynamic schemas", () => {
      for (const opts of [
        {allErrors: true, code: {source: true, es5: true, lines: true}},
        {allErrors: false, code: {source: true, es5: false}},
      ]) {
        const ajvCjs = new _Ajv2020(opts)
        ajvCjs.addSchema(baseSchema)
        const vCjs = ajvCjs.compile(extSchema)
        const cjsCode = standaloneCode(ajvCjs, vCjs)
        const validateCjs = requireFromString(cjsCode) as AnyValidateFunction
        assertStandalone(validateCjs)

        const ajvEsm = new _Ajv2020({...opts, code: {...opts.code, esm: true}})
        ajvEsm.addSchema(baseSchema)
        const validateEsmRef = ajvEsm.compile(extSchema)
        const esmCode = standaloneCode(ajvEsm, validateEsmRef)
        const esmMod = importFromStringSync(esmCode) as {
          validate: AnyValidateFunction
          default: AnyValidateFunction
        }
        assertStandalone(esmMod.validate)
        assertStandalone(esmMod.default)
      }

      function assertStandalone(validate: AnyValidateFunction): void {
        assert.strictEqual(validate({nodes: [{id: 1, child: {id: 2}}]}), true)
        assert.strictEqual(validate({nodes: [{id: "bad"}]}), false)
        assert.strictEqual(validate({nodes: [{id: 1, child: {id: 2, extra: true}}]}), false)
      }
    })
  })

  describe("draft2019 $recursiveAnchor / $recursiveRef and prototype-key anchor names", () => {
    it("should support non-root $recursiveAnchor in draft2019", () => {
      const schema = {
        $id: "https://example.com/rec/non-root",
        $defs: {
          node: {
            $recursiveAnchor: true,
            type: "object",
            properties: {
              value: {type: "number"},
              next: {$recursiveRef: "#"},
            },
            additionalProperties: false,
          },
        },
        $ref: "#/$defs/node",
      }

      const ajv = new _Ajv2019({strict: false})
      const validate = ajv.compile(schema)
      assert.strictEqual(validate({value: 1, next: {value: 2}}), true)
      assert.strictEqual(validate({value: 1, next: {value: "bad"}}), false)
    })

    it("should not collide with Object.prototype keys as $dynamicAnchor names", () => {
      const schema = {
        $id: "https://example.com/proto-anchor",
        type: "object",
        properties: {
          a: {$dynamicRef: "#toString"},
        },
        $defs: {
          s: {$dynamicAnchor: "toString", type: "string"},
        },
      }
      const ajv = new _Ajv2020({strict: false})
      const validate = ajv.compile(schema)
      assert.strictEqual(validate({a: "ok"}), true)
      assert.strictEqual(validate({a: 123}), false)
    })

    it("should support passContext, addUsedSchema: false, inlineRefs: 3, uri-js, and strict mode", () => {
      const contexts: unknown[] = []
      const ajv = new _Ajv2020({
        passContext: true,
        addUsedSchema: false,
        inlineRefs: 3,
        uriResolver: uriJs,
        strict: true,
      })
      ajv.addKeyword({
        keyword: "captureCxt",
        validate(this: unknown) {
          contexts.push(this)
          return true
        },
      })

      const schema = {
        $id: "https://example.com/opts-test",
        $dynamicAnchor: "node",
        type: "object",
        properties: {
          name: {type: "string", captureCxt: true},
          next: {$dynamicRef: "#node"},
        },
        required: ["name"],
        additionalProperties: false,
      }

      const validate = ajv.compile(schema)
      const ctx = {tag: "custom"}
      assert.strictEqual(validate.call(ctx, {name: "a", next: {name: "b"}}), true)
      assert.strictEqual(contexts.length, 2)
      assert.strictEqual(contexts[0], ctx)
      assert.strictEqual(contexts[1], ctx)
      assert.strictEqual(validate.call(ctx, {name: "a", next: {name: 1}}), false)
    })

    it("should enter resource dynamic scope when targeting a subschema via JSON pointer", () => {
      const schema = {
        $id: "https://example.com/ptr-entry/root",
        $ref: "sub#/$defs/helper",
        $defs: {
          sub: {
            $id: "sub",
            $defs: {
              helper: {$dynamicRef: "#item"},
              item: {$dynamicAnchor: "item", type: "string"},
            },
          },
        },
      }
      const ajv = new _Ajv2020({strict: false})
      const validate = ajv.compile(schema)
      assert.strictEqual(validate("ok"), true)
      assert.strictEqual(validate(123), false)
    })

    it("should support $async schemas with $dynamicAnchor and $dynamicRef", async () => {
      const ajv = new _Ajv2020({strict: false})
      ajv.addKeyword({
        keyword: "isEvenAsync",
        async: true,
        type: "number",
        validate: (_sch: unknown, data: number) => Promise.resolve(data % 2 === 0),
      })

      const schema = {
        $async: true,
        $id: "https://example.com/async-dyn",
        type: "object",
        properties: {
          val: {$dynamicRef: "#num"},
        },
        $defs: {
          num: {
            $async: true,
            $dynamicAnchor: "num",
            type: "number",
            isEvenAsync: true,
          },
        },
      }

      const validate = ajv.compile(schema)
      assert.deepStrictEqual(await validate({val: 4}), {val: 4})
      let failed = false
      try {
        await validate({val: 3})
      } catch (e) {
        failed = e instanceof _Ajv2020.ValidationError
      }
      assert.strictEqual(failed, true)
    })

    it("should handle $async dynamic anchor overriding sync bookend in $async schema (case 1)", async () => {
      for (const allErrors of [false, true]) {
        const ajv = new _Ajv2020({allErrors, strict: false, code: {source: true}})
        ajv.addKeyword({
          keyword: "isEvenAsync",
          async: true,
          type: "number",
          validate: (_sch: unknown, data: number) => Promise.resolve(data % 2 === 0),
        })

        const base = {
          $async: true,
          $id: "https://example.com/async-sync-bookend/base",
          type: "object",
          properties: {
            val: {$dynamicRef: "#num"},
          },
          $defs: {
            num: {$dynamicAnchor: "num", type: "number"},
          },
        }
        const outer = {
          $async: true,
          $id: "https://example.com/async-sync-bookend/outer",
          $ref: "https://example.com/async-sync-bookend/base",
          $defs: {
            num: {$async: true, $dynamicAnchor: "num", type: "number", isEvenAsync: true},
          },
        }

        ajv.addSchema(base)
        const validate = ajv.compile(outer)
        assert.deepStrictEqual(await validate({val: 4}), {val: 4})
        await assertValidationError(() => validate({val: 3}))
        await assertValidationError(() => validate({val: "bad"}))

        const ajvSa = new _Ajv2020({allErrors, strict: false, code: {source: true}})
        const baseSa = {
          $async: true,
          $id: "https://example.com/async-sync-bookend-sa/base",
          type: "object",
          properties: {val: {$dynamicRef: "#num"}},
          $defs: {num: {$dynamicAnchor: "num", type: "number"}},
        }
        const outerSa = {
          $async: true,
          $id: "https://example.com/async-sync-bookend-sa/outer",
          $ref: "https://example.com/async-sync-bookend-sa/base",
          $defs: {num: {$async: true, $dynamicAnchor: "num", type: "number", minimum: 10}},
        }
        ajvSa.addSchema(baseSa)
        const cjsValidate = requireFromString(
          standaloneCode(ajvSa, ajvSa.compile(outerSa))
        ) as AnyValidateFunction
        assert.deepStrictEqual(await cjsValidate({val: 12}), {val: 12})
        await assertValidationError(() => cjsValidate({val: 5}))

        const ajvEsm = new _Ajv2020({allErrors, strict: false, code: {source: true, esm: true}})
        ajvEsm.addSchema(baseSa)
        const esmMod = importFromStringSync(standaloneCode(ajvEsm, ajvEsm.compile(outerSa))) as {
          default: AnyValidateFunction
        }
        assert.deepStrictEqual(await esmMod.default({val: 12}), {val: 12})
        await assertValidationError(() => esmMod.default({val: 5}))
      }
    })

    it("should handle sync dynamic anchor overriding $async bookend in $async schema (case 2)", async () => {
      for (const allErrors of [false, true]) {
        const ajv = new _Ajv2020({allErrors, strict: false, code: {source: true}})
        ajv.addKeyword({
          keyword: "isEvenAsync",
          async: true,
          type: "number",
          validate: (_sch: unknown, data: number) => Promise.resolve(data % 2 === 0),
        })

        const base = {
          $async: true,
          $id: "https://example.com/sync-async-bookend/base",
          type: "object",
          properties: {
            val: {$dynamicRef: "#num"},
          },
          $defs: {
            num: {$async: true, $dynamicAnchor: "num", type: "number", isEvenAsync: true},
          },
        }
        const outer = {
          $async: true,
          $id: "https://example.com/sync-async-bookend/outer",
          $ref: "https://example.com/sync-async-bookend/base",
          $defs: {
            num: {$dynamicAnchor: "num", type: "number", minimum: 10},
          },
        }

        ajv.addSchema(base)
        const validate = ajv.compile(outer)
        assert.deepStrictEqual(await validate({val: 11}), {val: 11})
        await assertValidationError(() => validate({val: 4}))
        await assertValidationError(() => validate({val: "bad"}))

        const ajvSa = new _Ajv2020({allErrors, strict: false, code: {source: true}})
        const baseSa = {
          $async: true,
          $id: "https://example.com/sync-async-bookend-sa/base",
          type: "object",
          properties: {val: {$dynamicRef: "#num"}},
          $defs: {num: {$async: true, $dynamicAnchor: "num", type: "number", maximum: 100}},
        }
        const outerSa = {
          $async: true,
          $id: "https://example.com/sync-async-bookend-sa/outer",
          $ref: "https://example.com/sync-async-bookend-sa/base",
          $defs: {num: {$dynamicAnchor: "num", type: "number", minimum: 10}},
        }
        ajvSa.addSchema(baseSa)
        const cjsValidate = requireFromString(
          standaloneCode(ajvSa, ajvSa.compile(outerSa))
        ) as AnyValidateFunction
        assert.deepStrictEqual(await cjsValidate({val: 11}), {val: 11})
        await assertValidationError(() => cjsValidate({val: 4}))

        const ajvEsm = new _Ajv2020({allErrors, strict: false, code: {source: true, esm: true}})
        ajvEsm.addSchema(baseSa)
        const esmMod = importFromStringSync(standaloneCode(ajvEsm, ajvEsm.compile(outerSa))) as {
          default: AnyValidateFunction
        }
        assert.deepStrictEqual(await esmMod.default({val: 11}), {val: 11})
        await assertValidationError(() => esmMod.default({val: 4}))
      }
    })

    it("should throw when sync schema $dynamicRef resolves to $async dynamic anchor at runtime (case 3)", async () => {
      for (const allErrors of [false, true]) {
        for (const es5 of [false, true]) {
          const ajv = new _Ajv2020({allErrors, strict: false, code: {source: true, es5}})
          const base = {
            $id: "https://example.com/sync-ref-async-dyn/base",
            type: "object",
            properties: {
              val: {$dynamicRef: "#num"},
            },
            $defs: {
              num: {$dynamicAnchor: "num", type: "number"},
            },
          }
          const outer = {
            $async: true,
            $id: "https://example.com/sync-ref-async-dyn/outer",
            $ref: "https://example.com/sync-ref-async-dyn/base",
            $defs: {
              num: {$async: true, $dynamicAnchor: "num", type: "number", minimum: 10},
            },
          }

          ajv.addSchema(base)
          const validate = ajv.compile(outer)
          await assert.rejects(
            () => Promise.resolve(validate({val: 12})),
            /async schema referenced by sync schema/
          )
          await assert.rejects(
            () => Promise.resolve(validate({val: 3})),
            /async schema referenced by sync schema/
          )

          const cjsValidate = requireFromString(
            standaloneCode(ajv, validate)
          ) as AnyValidateFunction
          await assert.rejects(
            () => Promise.resolve(cjsValidate({val: 12})),
            /async schema referenced by sync schema/
          )
          await assert.rejects(
            () => Promise.resolve(cjsValidate({val: 3})),
            /async schema referenced by sync schema/
          )

          const ajvEsm = new _Ajv2020({
            allErrors,
            strict: false,
            code: {source: true, es5, esm: true},
          })
          ajvEsm.addSchema(base)
          const esmMod = importFromStringSync(standaloneCode(ajvEsm, ajvEsm.compile(outer))) as {
            default: AnyValidateFunction
          }
          await assert.rejects(
            () => Promise.resolve(esmMod.default({val: 12})),
            /async schema referenced by sync schema/
          )
          await assert.rejects(
            () => Promise.resolve(esmMod.default({val: 3})),
            /async schema referenced by sync schema/
          )
        }
      }
    })

    it("should not let non-root $recursiveAnchor in $defs hijack resource root or inner resource", () => {
      const ajv = new _Ajv2019({strict: false})
      const rootWithDefsAnchor = {
        $id: "https://example.com/rec/defs-does-not-hijack-root",
        $defs: {
          helper: {$recursiveAnchor: true, type: "string"},
        },
        type: "object",
        properties: {
          next: {$recursiveRef: "#"},
        },
        additionalProperties: false,
      }
      const v1 = ajv.compile(rootWithDefsAnchor)
      assert.strictEqual(v1({next: {next: {}}}), true)
      assert.strictEqual(v1({next: "bad"}), false)

      const outerCallingInner = {
        $id: "https://example.com/rec/defs-does-not-hijack-inner",
        $defs: {
          helper: {$recursiveAnchor: true, type: "string"},
          inner: {
            $id: "inner",
            $recursiveAnchor: true,
            anyOf: [
              {type: "integer"},
              {type: "object", additionalProperties: {$recursiveRef: "#"}},
            ],
          },
        },
        $ref: "inner",
      }
      const v2 = ajv.compile(outerCallingInner)
      assert.strictEqual(v2({a: {b: 42}}), true)
      assert.strictEqual(v2({a: "bad"}), false)
    })

    it("should share compiled validator for embedded $id $dynamicAnchor and optimize unused dynamic scope", () => {
      const ajv = new _Ajv2020({code: {source: true}, strict: false})
      const schemaWithRefAndAnchor = {
        $id: "https://example.com/shared-anchor/root",
        properties: {
          a: {
            $id: "bar",
            $dynamicAnchor: "baz",
            type: "object",
            properties: {
              x: {type: "string"},
              next: {$dynamicRef: "#baz"},
            },
          },
          b: {$ref: "bar"},
        },
      }
      const sharedCode = standaloneCode(ajv, ajv.compile(schemaWithRefAndAnchor))
      assert.strictEqual((sharedCode.match(/function validate\d+/g) || []).length, 2)

      const unusedScopeSchema = {
        $id: "https://example.com/unused-scope/root",
        $dynamicAnchor: "unused",
        type: "string",
      }
      const unusedScopeCode = standaloneCode(ajv, ajv.compile(unusedScopeSchema))
      assert.strictEqual(unusedScopeCode.includes("Object.assign"), false)
      assert.strictEqual(unusedScopeCode.includes("dynamicAnchors0"), false)
    })

    async function assertValidationError(fn: () => unknown): Promise<void> {
      let err: unknown
      try {
        await fn()
      } catch (e) {
        err = e
      }
      assert.strictEqual(err instanceof _Ajv2020.ValidationError, true)
    }
  })
})
