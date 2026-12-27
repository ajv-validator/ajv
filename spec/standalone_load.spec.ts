import loadFromString from "../dist/standalone/load"
import * as assert from "assert"
import * as fs from "fs"
import * as os from "os"
import * as path from "path"

describe("standalone code loader", () => {
  it("should return module.exports", () => {
    const m = loadFromString('"use strict"; module.exports = {a: 1}') as {a: number}
    assert.deepStrictEqual(m, {a: 1})
  })

  it("should support assignments to exports", () => {
    const m = loadFromString('"use strict"; exports.a = 1; exports["b-c"] = 2')
    assert.deepStrictEqual(m, {a: 1, "b-c": 2})
  })

  it("should use exports as this, as in a CommonJS module", () => {
    const m = loadFromString('"use strict"; exports.same = this === exports') as {same: boolean}
    assert.strictEqual(m.same, true)
  })

  it("should resolve packages that generated code requires", () => {
    const m = loadFromString(
      '"use strict"; module.exports = require("ajv/dist/runtime/equal").default'
    ) as (a: unknown, b: unknown) => boolean
    assert.strictEqual(m({a: [1]}, {a: [1]}), true)
    assert.strictEqual(m({a: [1]}, {a: [2]}), false)
  })

  it("should resolve relative requires from the current working directory", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ajv-standalone-"))
    const cwd = process.cwd()
    try {
      fs.writeFileSync(path.join(dir, "helper.js"), "module.exports = 42")
      process.chdir(dir)
      assert.strictEqual(loadFromString('module.exports = require("./helper.js")'), 42)
    } finally {
      process.chdir(cwd)
      fs.rmSync(dir, {recursive: true, force: true})
    }
  })

  it("should throw on invalid code", () => {
    assert.throws(() => loadFromString("module.exports = ("), SyntaxError)
  })

  it("should throw errors thrown by the code", () => {
    assert.throws(() => loadFromString('throw new Error("boom")'), /boom/)
  })
})
