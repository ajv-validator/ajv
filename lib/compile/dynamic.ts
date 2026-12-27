import type {AnySchema, AnySchemaObject} from "../types"
import {SchemaEnv, compileSchema, getCompilingSchema, SchemaObjCxt} from "."
import {_, getProperty, Code, CodeGen, Name} from "./codegen"
import N from "./names"
import {normalizeId} from "./resolve"
import {useFunc} from "./util"
import {isOwnProperty} from "../vocabularies/code"
import bindAnchors from "../runtime/dynamicScope"

type Bindings = (string | SchemaEnv)[]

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
  const tables: Bindings[] = []
  if (resource !== it.resource && resource.anchors.size) {
    tables.push(resourceBindings(it, resource, "bindings", resource.anchors))
  }
  if (it.schema.$recursiveAnchor === true) {
    tables.push(resourceBindings(it, resource, "recursiveBindings", [["", resource.schema]]))
  }
  it.resource = resource
  if (!tables.length) return
  const scope = gen.var("dynamicScope")
  const codes = tables.map((bindings, i) => bindCode(gen, i ? scope : parent, bindings))
  gen.if(_`${scope} === undefined`, () => {
    for (const code of codes) gen.assign(scope, code)
  })
  it.dynamicScope = scope
}

export function resetResources(resources?: ResourceIndex): void {
  resources?.forEach((resource) => {
    resource.validators.clear()
    delete resource.bindings
    delete resource.recursiveBindings
  })
}

function bindCode(gen: CodeGen, scope: Name, bindings: Bindings): Code {
  const table = gen.scopeValue("anchors", {ref: bindings})
  const call = _`${useFunc(gen, bindAnchors)}(${scope}, ${table})`
  if (bindings.length > 2) return call
  const anchor = bindings[0] as string
  const value = _`${scope}${getProperty(anchor)}`
  return _`${isOwnProperty(gen, scope, anchor)} && ${value} !== undefined ? ${scope} : ${call}`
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
  const envs: SchemaEnv[] = []
  for (const [anchor, schema] of anchors) {
    const env = anchorEnv(it, resource, schema)
    bindings.push(anchor, env)
    envs.push(env)
  }
  for (const env of envs) {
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
