import * as ajv from "../dist/ajv"
import * as ajv2019 from "../dist/2019"
import * as ajv2020 from "../dist/2020"
import * as ajvJTD from "../dist/jtd"
import * as core from "../dist/core"
import * as codegen from "../dist/compile/codegen"
import * as assert from "assert"

describe("CodeGen exports", () => {
  for (const [name, entry] of Object.entries({ajv, ajv2019, ajv2020, ajvJTD, core})) {
    it(`should export ValueScope, and, or and not from ${name}`, () => {
      assert.strictEqual(entry.ValueScope, codegen.ValueScope)
      assert.strictEqual(entry.and, codegen.and)
      assert.strictEqual(entry.or, codegen.or)
      assert.strictEqual(entry.not, codegen.not)
    })
  }

  it("should build boolean expressions", () => {
    const [a, b, c] = ["a", "b", "c"].map((n) => new ajv.Name(n))
    assert.strictEqual(ajv.and(a, ajv.or(b, ajv.not(c))).toString(), "a && (b || (!c))")
  })
})
