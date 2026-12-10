import type {SchemaObjCxt} from "."
import type {AnySchemaObject} from "../types"
import {SchemaEnv, compileSchema} from "."
import {_, or, getProperty, Name} from "./codegen"
import {normalizeId, resolveUrl} from "./resolve"
import N from "./names"
import * as traverse from "json-schema-traverse"

interface Anchor {
  name: string
  schema: AnySchemaObject
  baseId: string
  environment?: SchemaEnv
}
const resources = new WeakMap<SchemaEnv, Map<string, Anchor[]>>()

// Anchors belong to a resource, even when their subschema is not evaluated.
function resourceAnchors(it: SchemaObjCxt): Anchor[] {
  const {root} = it.schemaEnv
  let index = resources.get(root)
  if (!index) {
    index = new Map()
    resources.set(root, index)
    const bases: {[pointer: string]: string} = Object.create(null)
    const {schemaId, uriResolver} = it.opts
    traverse(root.schema as AnySchemaObject, {allKeys: true}, (schema, pointer, _root, parent) => {
      let baseId = parent === undefined ? root.baseId : bases[parent]
      const newResource = parent === undefined || typeof schema[schemaId] === "string"
      if (parent !== undefined && schema[schemaId]) {
        baseId = resolveUrl(uriResolver, baseId, schema[schemaId])
      }
      bases[pointer] = baseId
      const names: string[] = []
      if (typeof schema.$dynamicAnchor === "string") names.push(schema.$dynamicAnchor)
      if (newResource && schema.$recursiveAnchor === true) names.push("")
      for (const name of names) {
        const key = normalizeId(baseId)
        const anchors = index!.get(key) || []
        anchors.push({name, schema, baseId})
        index!.set(key, anchors)
      }
    })
  }
  return index.get(normalizeId(it.baseId)) || []
}

export function enterDynamicResource(it: SchemaObjCxt): Name | undefined {
  if (!it.opts.dynamicRef) return
  const anchors = resourceAnchors(it)
  if (!anchors.length) return
  const {gen, schemaEnv, self} = it
  const previous = gen.const("previousAnchors", N.dynamicAnchors)
  const missing = anchors.map(
    ({name}) => _`!Object.prototype.hasOwnProperty.call(${previous}, ${name})`
  )
  gen.if(or(_`!${previous}`, ...missing), () => {
    const scope = gen.const("resourceAnchors", _`Object.create(null)`)
    gen.forOf("anchor", _`Object.keys(${previous} || {})`, (key) => {
      gen.assign(_`${scope}[${key}]`, _`${previous}[${key}]`)
    })
    gen.assign(N.dynamicAnchors, scope)
    for (const anchor of anchors) {
      const env = (anchor.environment ||= new SchemaEnv({
        schema: anchor.schema,
        root: schemaEnv.root,
        baseId: anchor.baseId,
        schemaId: it.opts.schemaId,
        meta: schemaEnv.meta,
      }))
      const compiled = env.validate ? env : compileSchema.call(self, env)
      anchor.environment = compiled
      const validate = compiled.validate
        ? gen.scopeValue("validate", {ref: compiled.validate})
        : _`${gen.scopeValue("wrapper", {ref: compiled})}.validate`
      const binding = _`${scope}${getProperty(anchor.name)}`
      gen.if(_`!${binding}`, () => gen.assign(binding, validate))
    }
  })
  return previous
}
