import type {AnySchema, AnySchemaObject} from "../types"
import {SchemaEnv, compileSchema, SchemaObjCxt} from "."
import {_, Code, getProperty, or, not} from "./codegen"
import N from "./names"
import {isOwnProperty} from "../vocabularies/code"
import {normalizeId} from "./resolve"
import {getValidateCode} from "../vocabularies/core/ref"

export interface SchemaResource {
  baseId: string
  schema: AnySchemaObject
  anchors: Map<string, AnySchemaObject>
  validators: Map<AnySchema, SchemaEnv>
}

export type ResourceIndex = Map<string, SchemaResource>

const scopePrototype: object = Object.create(null)

export function enterDynamicResource(it: SchemaObjCxt): void {
  const resource = it.schemaEnv.root.resources?.get(normalizeId(it.baseId))
  if (!resource) return
  const anchors = new Map(resource === it.resource ? undefined : resource.anchors)
  if (it.schema.$recursiveAnchor === true && it.schema !== resource.schema) {
    anchors.set("", resource.schema)
  }
  it.resource = resource
  if (!anchors.size) return
  const {gen} = it
  const parent = it.dynamicScope || N.dynamicAnchors
  const scope = gen.var("dynamicScope")
  const missing = [...anchors.keys()].map((anchor) =>
    or(not(isOwnProperty(gen, parent, anchor)), _`${parent}${getProperty(anchor)} === undefined`)
  )
  gen.if(_`${scope} === undefined`, () => {
    gen.if(
      or(...missing),
      () => {
        const prototype = gen.scopeValue("obj", {ref: scopePrototype, code: _`Object.create(null)`})
        gen.assign(scope, _`Object.create(${prototype})`)
        gen.forIn("anchor", parent, (anchor) => {
          gen.if(isOwnProperty(gen, parent, anchor), () => {
            gen.assign(_`${scope}[${anchor}]`, _`${parent}[${anchor}]`)
          })
        })
        for (const [anchor, schema] of anchors) {
          const target = _`${scope}${getProperty(anchor)}`
          gen.if(or(not(isOwnProperty(gen, scope, anchor)), _`${target} === undefined`), () =>
            gen.assign(target, anchorValidator(it, resource, schema))
          )
        }
      },
      () => gen.assign(scope, parent)
    )
  })
  it.dynamicScope = scope
}

function anchorValidator(
  it: SchemaObjCxt,
  resource: SchemaResource,
  schema: AnySchemaObject
): Code {
  if (schema.$async) throw new Error("async dynamic anchors are not supported")
  if (schema === it.schemaEnv.schema) return it.validateName
  const env = compileSchema.call(
    it.self,
    new SchemaEnv({
      schema,
      schemaId: it.opts.schemaId,
      root: it.schemaEnv.root,
      baseId: resource.baseId,
      meta: it.schemaEnv.root.meta,
    })
  )
  return getValidateCode(it.gen, env)
}
