import type {AnySchema, CodeKeywordDefinition} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import MissingRefError from "../../compile/ref_error"
import {_, nil, getProperty, Code, Name} from "../../compile/codegen"
import N from "../../compile/names"
import {SchemaEnv, resolveRef} from "../../compile"
import {ANCHOR, normalizeId} from "../../compile/resolve"
import {callValidateCode, isOwnProperty} from "../code"
import {addErrorsFrom, addEvaluatedFrom, callRef, getValidate, inlineRefSchema} from "../core/ref"

const def: CodeKeywordDefinition = {
  keyword: "$dynamicRef",
  schemaType: "string",
  code: (cxt) => dynamicRef(cxt, cxt.schema),
}

export function dynamicRef(cxt: KeywordCxt, ref: string): void {
  const {gen, keyword, it} = cxt
  const {baseId, schemaEnv: env, validateName, opts, self} = it
  const {root} = env

  if (keyword === "$recursiveRef" && ref !== "#") {
    throw new Error(`"${keyword}" only supports "#"`)
  }

  const schOrEnv = resolveTarget()
  const anchor = getDynamicAnchor()

  if (anchor === undefined) {
    if (schOrEnv instanceof SchemaEnv) {
      const v = schOrEnv === env ? validateName : getValidate(cxt, schOrEnv)
      return callRef(cxt, v, schOrEnv, schOrEnv.$async)
    }
    return inlineRefSchema(cxt, schOrEnv, ref)
  }

  const targetEnv = getTargetEnv(anchor)
  const fallback = targetEnv === env ? validateName : getValidate(cxt, targetEnv)
  const da = it.dynamicAnchors || N.dynamicAnchors
  const v = gen.let("_v", _`${da}${getProperty(anchor)}`)

  if (it.allErrors) {
    _dynamicRef()
  } else {
    const valid = gen.let("valid", false)
    _dynamicRef(valid)
    cxt.ok(valid)
  }

  function resolveTarget(): AnySchema | SchemaEnv {
    if ((ref === "#" || ref === "#/") && normalizeId(baseId) === normalizeId(root.baseId)) {
      return root
    }
    const target = resolveRef.call(self, root, baseId, ref)
    if (target === undefined) throw new MissingRefError(opts.uriResolver, baseId, ref)
    return target
  }

  function getDynamicAnchor(): string | undefined {
    if (keyword === "$recursiveRef") {
      return root.dynamicAnchors[normalizeId(baseId)]?.[""] ? "" : undefined
    }
    const {fragment} = opts.uriResolver.parse(ref)
    return fragment &&
      ANCHOR.test(fragment) &&
      schOrEnv instanceof SchemaEnv &&
      typeof schOrEnv.schema == "object" &&
      schOrEnv.schema.$dynamicAnchor === fragment
      ? fragment
      : undefined
  }

  function getTargetEnv(dynAnchor: string): SchemaEnv {
    if (dynAnchor === "") {
      const entry = root.dynamicAnchors[normalizeId(baseId)]?.[""]
      if (entry?.env) return entry.env
    }
    return schOrEnv as SchemaEnv
  }

  function _dynamicRef(valid?: Name): void {
    gen.if(
      _`${v} && ${isOwnProperty(gen, da, anchor as string)}`,
      () => callDynamicValidate(valid),
      _callRef(fallback, valid, targetEnv, targetEnv.$async)
    )
  }

  function callDynamicValidate(valid?: Name): void {
    const passCxt = opts.passContext ? N.this : nil
    const res = gen.name("_res")
    if (env.$async) {
      gen.try(
        () => {
          gen.const(res, callValidateCode(cxt, v, passCxt))
          gen.if(
            _`typeof ${res} == "boolean"`,
            () => handleSyncResult(res, valid),
            () => {
              gen.code(_`await ${res}`)
              handlePass(valid)
            }
          )
        },
        (e) => {
          gen.if(_`!(${e} instanceof ${it.ValidationError as Name})`, () => gen.throw(e))
          addErrorsFrom(gen, e)
        }
      )
    } else {
      gen.let(res)
      gen.if(
        _`${v}.$async || typeof (${res} = ${callValidateCode(cxt, v, passCxt)}) != "boolean"`,
        () => {
          gen.if(_`${res} && typeof ${res}.then == "function"`, () =>
            gen.code(_`${res}.then(undefined, function(){})`)
          )
          gen.throw(_`new Error("async schema referenced by sync schema")`)
        },
        () => handleSyncResult(res, valid)
      )
    }
  }

  function handleSyncResult(res: Name, valid?: Name): void {
    gen.if(
      res,
      () => handlePass(valid),
      () => addErrorsFrom(gen, v)
    )
  }

  function handlePass(valid?: Name): void {
    addEvaluatedFrom(cxt, v)
    if (valid) gen.assign(valid, true)
  }

  function _callRef(validate: Code, valid?: Name, sch?: SchemaEnv, $async?: boolean): () => void {
    return valid
      ? () =>
          gen.block(() => {
            callRef(cxt, validate, sch, $async)
            gen.assign(valid, true)
          })
      : () => callRef(cxt, validate, sch, $async)
  }
}

export default def
