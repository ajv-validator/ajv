import type Ajv from "../dist/core"
import type {SchemaObject, AsyncSchema} from ".."
import _Ajv from "./ajv2019"
import getAjvInstances from "./ajv_instances"
import options from "./ajv_options"
import * as assert from "assert"

describe("recursiveRef and dynamicRef", () => {
  let ajvs: Ajv[]

  beforeEach(() => {
    ajvs = getAjvInstances(_Ajv, options)
  })

  describe("recursiveRef", () => {
    it("should allow extending recursive schema with recursiveRef (draft2019-09)", () => {
      const treeSchema = {
        $id: "https://example.com/tree",
        $recursiveAnchor: true,
        type: "object",
        required: ["data"],
        properties: {
          data: true,
          children: {
            type: "array",
            items: {
              $recursiveRef: "#",
            },
          },
        },
      }

      const strictTreeSchema = {
        $id: "https://example.com/strict-tree",
        $recursiveAnchor: true,
        $ref: "tree",
        type: "object",
        unevaluatedProperties: false,
      }

      testTree(treeSchema, strictTreeSchema)
    })
  })

  describe("dynamicRef", () => {
    it("should allow extending recursive schema with dynamicRef (future draft2020)", () => {
      const treeSchema = {
        $id: "https://example.com/tree",
        $dynamicAnchor: "node",
        type: "object",
        required: ["data"],
        properties: {
          data: true,
          children: {
            type: "array",
            items: {
              $dynamicRef: "#node",
            },
          },
        },
      }

      const strictTreeSchema = {
        $id: "https://example.com/strict-tree",
        $dynamicAnchor: "node",
        $ref: "tree",
        type: "object",
        unevaluatedProperties: false,
      }

      testTree(treeSchema, strictTreeSchema)
    })

    it("should throw if $dynamicRef is not a fragment", () => {
      ajvs.forEach((ajv) =>
        assert.throws(
          () => ajv.compile({$dynamicRef: "https://example.com/tree#node"}),
          /"\$dynamicRef" only supports hash fragment reference/
        )
      )
    })
  })

  describe("asynchronous schemas", () => {
    it("should throw at a dynamic reference in an async schema", () => {
      const schema: AsyncSchema = {$async: true, properties: {child: {$recursiveRef: "#"}}}
      ajvs.forEach((ajv) =>
        assert.throws(() => ajv.compile(schema), /async dynamic references are not supported/)
      )
    })

    it("should throw at a dynamic anchor in an async schema", () => {
      const schemas: AsyncSchema[] = [
        {$async: true, $dynamicAnchor: "node", type: "object"},
        {$async: true, $recursiveAnchor: true, type: "object"},
        {
          $async: true,
          $dynamicAnchor: "node",
          type: "object",
          properties: {child: {$dynamicRef: "#node"}},
        },
        {
          $async: true,
          $recursiveAnchor: true,
          $defs: {tree: {type: "object", properties: {child: {$recursiveRef: "#"}}}},
          $ref: "#/$defs/tree",
        },
      ]
      ajvs.forEach((ajv) => {
        for (const schema of schemas) {
          assert.throws(() => ajv.compile(schema), /async dynamic anchors are not supported/)
        }
      })
    })

    it("should throw at an async schema binding an anchor of a sync schema it references", () => {
      ajvs.forEach((ajv) => {
        ajv.addSchema({
          $id: "https://example.com/b",
          $dynamicAnchor: "node",
          type: "object",
          properties: {child: {$dynamicRef: "#node"}},
        })
        assert.throws(
          () => ajv.compile({$async: true, $dynamicAnchor: "node", $ref: "https://example.com/b"}),
          /async dynamic anchors are not supported/
        )
      })
    })

    it("should validate dynamic references in a sync schema under an async root", async () => {
      for (const ajv of ajvs) {
        const validate = ajv.compile({
          $async: true,
          $defs: {
            tree: {
              $dynamicAnchor: "node",
              type: "object",
              properties: {n: {type: "number"}, child: {$dynamicRef: "#node"}},
            },
          },
          $ref: "#/$defs/tree",
        })
        assert.deepStrictEqual(await validate({child: {n: 1}}), {child: {n: 1}})
        await assert.rejects(validate({child: {n: "x"}}))
      }
    })
  })

  describe("keywords after a passing reference", () => {
    it("should apply keywords after $recursiveRef", () => {
      testKeywordsAfterRef({
        $id: "https://example.com/recursive-const",
        $recursiveAnchor: true,
        type: ["object", "number"],
        properties: {child: {$recursiveRef: "#", const: 1}},
      })
    })

    it("should apply keywords after $dynamicRef", () => {
      testKeywordsAfterRef({
        $id: "https://example.com/dynamic-const",
        $dynamicAnchor: "node",
        type: ["object", "number"],
        properties: {child: {$dynamicRef: "#node", const: 1}},
      })
    })
  })

  function testKeywordsAfterRef(schema: SchemaObject): void {
    ajvs.forEach((ajv) => {
      const validate = ajv.compile(schema)
      assert.strictEqual(validate({child: 1}), true)
      assert.strictEqual(validate({child: 2}), false)
    })
  }

  function testTree(treeSchema: SchemaObject, strictTreeSchema: SchemaObject): void {
    const validTree = {
      data: 1,
      children: [
        {
          data: 2,
          children: [{data: 3}],
        },
      ],
    }

    const invalidTree = {
      data: 1,
      children: [
        {
          data: 2,
          children: {},
        },
      ],
    }

    const treeWithExtra = {
      data: 1,
      children: [{data: 2, extra: 2}],
    }

    const treeWithDeepExtra = {
      data: 1,
      children: [
        {
          data: 2,
          children: [{data: 3, extra: 3}],
        },
      ],
    }

    ajvs.forEach((ajv) => {
      const validate = ajv.compile(treeSchema)
      assert.strictEqual(validate(validTree), true)
      assert.strictEqual(validate(invalidTree), false)
      assert.strictEqual(validate(treeWithExtra), true) // because unevaluated props allowed
      assert.strictEqual(validate(treeWithDeepExtra), true) // because unevaluated props allowed
      const validateStrict = ajv.compile(strictTreeSchema)
      assert.strictEqual(validateStrict(validTree), true)
      assert.strictEqual(validateStrict(invalidTree), false)
      assert.strictEqual(validateStrict(treeWithExtra), false) // because "extra" is "unevaluated"
      assert.strictEqual(validateStrict(treeWithDeepExtra), false) // because "extra" is "unevaluated"
    })
  }
})
