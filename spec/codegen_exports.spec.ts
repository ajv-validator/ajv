import * as ajv from "../dist/ajv"
import * as codegen from "../dist/compile/codegen"
import * as assert from "assert"

describe("CodeGen exports of ajv", () => {
  it("should export ValueScope, and, or and not", () => {
    assert.strictEqual(ajv.ValueScope, codegen.ValueScope)
    assert.strictEqual(ajv.and, codegen.and)
    assert.strictEqual(ajv.or, codegen.or)
    assert.strictEqual(ajv.not, codegen.not)
    const [a, b, c] = ["a", "b", "c"].map((n) => new ajv.Name(n))
    assert.strictEqual(ajv.and(a, ajv.or(b, ajv.not(c))).toString(), "a && (b || (!c))")
  })
})
