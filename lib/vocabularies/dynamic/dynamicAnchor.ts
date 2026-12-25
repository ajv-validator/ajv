import type {CodeKeywordDefinition} from "../../types"
import type {SchemaObjCxt} from "../../compile"
import type {DynamicAnchorEntry} from "../../compile/resolve"
import {_, nil, and, not, getProperty, Code} from "../../compile/codegen"
import N from "../../compile/names"
import {SchemaEnv, compileSchema, resolveRef} from "../../compile"
import {normalizeId} from "../../compile/resolve"
import {isOwnProperty} from "../code"
import {getValidate} from "../core/ref"

const def: CodeKeywordDefinition = {
  keyword: "$dynamicAnchor",
  schemaType: "string",
  code() {},
}

export function enterDynamicScope(it: SchemaObjCxt, isTop: boolean): void {
  if (!it.opts.dynamicRef) return
  const {schemaEnv, gen} = it
  const resId = normalizeId(it.baseId)
  const anchors = schemaEnv.root.dynamicAnchors[resId]
  if (!anchors) return
  const keys = Object.keys(anchors)
  if (!keys.length) return

  const anchorEntries: [string, Code][] = keys.map((anchor) => [
    anchor,
    getAnchorValidate(it, anchors[anchor] as DynamicAnchorEntry, anchor, resId, isTop),
  ])

  const parentDa = it.dynamicAnchors || N.dynamicAnchors
  const da = gen.let("dynamicAnchors", parentDa)
  const hasAll = and(
    ...anchorEntries.map(
      ([anchor]) => _`${isOwnProperty(gen, parentDa, anchor)} && ${parentDa}${getProperty(anchor)}`
    )
  )
  gen.if(not(hasAll), () => {
    const daCopy = gen.name("_da")
    const assignMissing = anchorEntries.reduce((code, [anchor, v]) => {
      const prop = _`${daCopy}${getProperty(anchor)}`
      return _`${code}if(!${prop})${prop}=${v};`
    }, nil)
    gen.assign(
      da,
      _`(function(${daCopy}){${assignMissing}return ${daCopy}}(Object.assign(Object.create(null),${parentDa})))`
    )
  })
  it.dynamicAnchors = da
}

function getAnchorValidate(
  it: SchemaObjCxt,
  entry: DynamicAnchorEntry,
  anchor: string,
  resId: string,
  isTop: boolean
): Code {
  const {gen, schemaEnv, self} = it
  const {root, schemaId} = schemaEnv
  if (isTop && entry.schema === schemaEnv.schema && resId === normalizeId(schemaEnv.baseId)) {
    entry.env = schemaEnv
    return it.validateName
  }
  let sch = entry.env
  if (!sch) {
    if (entry.schema === root.schema && resId === normalizeId(root.baseId)) {
      sch = root
    } else if (anchor || !self.opts.uriResolver.parse(it.baseId).fragment) {
      const resolved = resolveRef.call(self, root, it.baseId, `#${anchor}`)
      if (resolved instanceof SchemaEnv && resolved.schema === entry.schema) sch = resolved
    }
    if (!sch) {
      sch = new SchemaEnv({
        schema: entry.schema,
        schemaId,
        root,
        baseId: resId,
        localRefs: root.localRefs,
        meta: root.meta,
      })
    }
    entry.env = sch
  }
  if (!sch.validate) {
    sch = entry.env = compileSchema.call(self, sch)
  }
  return getValidate({gen}, sch)
}

export default def
