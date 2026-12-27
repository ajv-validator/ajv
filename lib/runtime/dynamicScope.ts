import type {AnyValidateFunction} from "../types"

type DynamicScope = {[Anchor in string]?: AnyValidateFunction}

type Bindings = (string | {validate?: AnyValidateFunction})[]

const prototype: DynamicScope = Object.create(null)

export default function bindAnchors(parent: DynamicScope, anchors: Bindings): DynamicScope {
  for (let i = 0; i < anchors.length; i += 2) {
    if (!isBound(parent, anchors[i] as string)) return bindMissing(parent, anchors, i)
  }
  return parent
}

function bindMissing(parent: DynamicScope, anchors: Bindings, start: number): DynamicScope {
  const scope: DynamicScope = Object.assign(Object.create(prototype), parent)
  for (let i = start; i < anchors.length; i += 2) {
    const anchor = anchors[i] as string
    const {validate} = anchors[i + 1] as {validate?: AnyValidateFunction}
    if (!isBound(scope, anchor)) scope[anchor] = validate
  }
  return scope
}

function isBound(scope: DynamicScope, anchor: string): boolean {
  return Object.prototype.hasOwnProperty.call(scope, anchor) && scope[anchor] !== undefined
}

bindAnchors.code = 'require("ajv/dist/runtime/dynamicScope").default'
