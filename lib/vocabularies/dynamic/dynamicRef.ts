import type {CodeKeywordDefinition} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {_, getProperty} from "../../compile/codegen"
import N from "../../compile/names"
import refDefinition, {callRef, getValidate} from "../core/ref"
import {SchemaEnv, resolveRef} from "../../compile"
import {resolveUrl} from "../../compile/resolve"
import MissingRefError from "../../compile/ref_error"

const def: CodeKeywordDefinition = {
  keyword: "$dynamicRef",
  schemaType: "string",
  code: (cxt) => dynamicRef(cxt, cxt.schema),
}

export function dynamicRef(cxt: KeywordCxt, ref: string): void {
  const {gen, it, keyword} = cxt
  const {self, baseId, schemaEnv, opts} = it
  const target = resolveRef.call(self, schemaEnv.root, baseId, ref)
  if (target === undefined) throw new MissingRefError(opts.uriResolver, baseId, ref)
  const schema = target instanceof SchemaEnv ? target.schema : target
  const fragment = opts.uriResolver.parse(resolveUrl(opts.uriResolver, baseId, ref)).fragment || ""
  const anchor = decodeURIComponent(fragment)
  const dynamic =
    typeof schema === "object" &&
    (keyword === "$recursiveRef"
      ? schema.$recursiveAnchor === true
      : anchor !== "" && anchor[0] !== "/" && schema.$dynamicAnchor === anchor)
  if (!dynamic || !(target instanceof SchemaEnv)) {
    refDefinition.code(cxt)
    return
  }
  const fallback = getValidate(cxt, target)
  const validate = gen.const(
    "dynamicValidate",
    _`${N.dynamicAnchors}${getProperty(anchor)} || ${fallback}`
  )
  callRef(cxt, validate, undefined, target.$async)
}

export default def
