import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject} from "../../dist/core"
import mergeEvaluatedItems from "../../dist/runtime/evaluatedItems"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

describe("items evaluated by contains", function () {
  let ajvs: (AjvCore | AjvPack)[]

  this.timeout(10000)

  before(() => {
    ajvs = withStandalone(
      getAjvInstances(_Ajv2020, {allErrors: true, inlineRefs: false, code: {es5: true}})
    )
  })

  it("should count items matched by contains in a valid anyOf branch", () => {
    assertResults(
      {anyOf: [{contains: {type: "string"}}, {prefixItems: [true]}], unevaluatedItems: false},
      [
        [["a", "b"], true],
        [[1, "a"], true],
        [[1, "a", 2], false],
        [[1, 2], false],
      ]
    )
  })

  it("should apply unevaluatedItems to the items not matched by contains", () => {
    assertResults(
      {prefixItems: [true], contains: {type: "string"}, unevaluatedItems: {type: "boolean"}},
      [
        [[1, "a", true], true],
        [[1, "a", 2], false],
        [[1, 2], false],
      ]
    )
    assertResults({contains: {type: "string"}, unevaluatedItems: true}, [[[1, "a"], true]])
  })

  it("should apply maxContains to the items recorded for unevaluatedItems", () => {
    assertResults(
      {contains: {type: "string"}, maxContains: 1, unevaluatedItems: {type: "number"}},
      [
        [["a", 1], true],
        [["a", "b"], false],
        [[1], false],
      ]
    )
  })

  it("should treat all items as evaluated by contains that every item matches", () => {
    assertResults({prefixItems: [{type: "number"}], contains: true, unevaluatedItems: false}, [
      [[1, "a"], true],
      [[], false],
    ])
  })

  it("should merge records of evaluated items", () => {
    assert.strictEqual(mergeEvaluatedItems(true, 1), true)
    assert.strictEqual(mergeEvaluatedItems(1, true), true)
    assert.strictEqual(mergeEvaluatedItems(2, undefined), 2)
    assert.strictEqual(mergeEvaluatedItems(undefined, 2), 2)
    assert.strictEqual(mergeEvaluatedItems(1, 3), 3)
    assert.strictEqual(mergeEvaluatedItems(3, 1), 3)
    assert.deepStrictEqual(mergeEvaluatedItems(2, [false, false, true]), [true, true, true])
    assert.deepStrictEqual(mergeEvaluatedItems([false, true], 3), [true, true, true])
    assert.deepStrictEqual(mergeEvaluatedItems([true], [false, false, true]), [true, false, true])
  })

  function assertResults(schema: AnySchemaObject, cases: [unknown, boolean][]): void {
    for (const ajv of ajvs) {
      const validate = ajv.compile(schema)
      for (const [data, valid] of cases) {
        assert.strictEqual(validate(data), valid, JSON.stringify(data))
      }
    }
  }
})
