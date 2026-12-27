import type {AnySchema, AnySchemaObject} from "../types"
import {SchemaEnv, compileSchema, getCompilingSchema, SchemaObjCxt} from "."
import {_, Code, CodeGen} from "./codegen"
import N from "./names"
import {normalizeId} from "./resolve"
import {useFunc} from "./util"
import bindAnchors from "../runtime/dynamicScope"

type Bindings = [string, SchemaEnv][]

export interface SchemaResource {
  baseId: string
  schema: AnySchemaObject
  anchors: Map<string, AnySchemaObject>
  validators: Map<AnySchema, SchemaEnv>
  bindings?: Bindings
  recursiveBindings?: Bindings
}

export type ResourceIndex = Map<string, SchemaResource>

export function enterDynamicResource(it: SchemaObjCxt): void {
  const resource = it.schemaEnv.root.resources?.get(normalizeId(it.baseId))
  if (!resource) return
  const {gen} = it
  const parent = it.dynamicScope || N.dynamicAnchors
  let entered: Code = parent
  if (resource !== it.resource && resource.anchors.size) {
    entered = bindCode(gen, entered, resourceBindings(it, resource, "bindings", resource.anchors))
  }
  if (it.schema.$recursiveAnchor === true) {
    const bindings = resourceBindings(it, resource, "recursiveBindings", [["", resource.schema]])
    entered = bindCode(gen, entered, bindings)
  }
  it.resource = resource
  if (entered === parent) return
  const scope = gen.var("dynamicScope")
  gen.if(_`${scope} === undefined`, () => gen.assign(scope, entered))
  it.dynamicScope = scope
}

export function resetResources(resources?: ResourceIndex): void {
  resources?.forEach((resource) => {
    resource.validators.clear()
    delete resource.bindings
    delete resource.recursiveBindings
  })
}

function bindCode(gen: CodeGen, scope: Code, bindings: Bindings): Code {
  return _`${useFunc(gen, bindAnchors)}(${scope}, ${gen.scopeValue("anchors", {ref: bindings})})`
}

function resourceBindings(
  it: SchemaObjCxt,
  resource: SchemaResource,
  key: "bindings" | "recursiveBindings",
  anchors: Iterable<[string, AnySchemaObject]>
): Bindings {
  const cached = resource[key]
  if (cached) return cached
  const bindings: Bindings = (resource[key] = [])
  for (const [anchor, schema] of anchors) bindings.push([anchor, anchorEnv(it, resource, schema)])
  for (const [, env] of bindings) {
    if (env.validate || resource.validators.get(env.schema) !== env) continue
    resource.validators.delete(env.schema)
    compileSchema.call(it.self, env)
  }
  return bindings
}

function anchorEnv(it: SchemaObjCxt, resource: SchemaResource, schema: AnySchemaObject): SchemaEnv {
  if (schema.$async) throw new Error("async dynamic anchors are not supported")
  if (schema === it.schemaEnv.schema) return it.schemaEnv
  const env = new SchemaEnv({
    schema,
    schemaId: it.opts.schemaId,
    root: it.schemaEnv.root,
    baseId: resource.baseId,
    meta: it.schemaEnv.root.meta,
  })
  const known = resource.validators.get(schema) || getCompilingSchema.call(it.self, env)
  if (known) return known
  resource.validators.set(schema, env)
  return env
}
