import type {AnyValidateFunction} from "../types"

type DynamicScope = {[Anchor in string]?: AnyValidateFunction}

const prototype: DynamicScope = Object.create(null)

export default function bindAnchors(
  parent: DynamicScope,
  anchors: [string, {validate?: AnyValidateFunction}][]
): DynamicScope {
  let scope = parent
  for (const [anchor, {validate}] of anchors) {
    if (Object.prototype.hasOwnProperty.call(scope, anchor) && scope[anchor] !== undefined) continue
    if (scope === parent) scope = Object.assign(Object.create(prototype), parent)
    scope[anchor] = validate
  }
  return scope
}

bindAnchors.code = 'require("ajv/dist/runtime/dynamicScope").default'
