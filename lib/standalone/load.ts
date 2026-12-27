import {createRequire} from "module"
import {join} from "path"

// Evaluates CommonJS source code and returns its `module.exports`.
// `require` calls in the code resolve from the current working directory.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function loadFromString(code: string): any {
  const mod = {exports: {}}
  const req = createRequire(join(process.cwd(), "noop.js"))
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
  const load = new Function("module", "exports", "require", code)
  load.call(mod.exports, mod, mod.exports, req)
  return mod.exports
}
