import type {CodeKeywordDefinition} from "../../types"
import type {KeywordCxt} from "../../compile/validate"

const def: CodeKeywordDefinition = {
  keyword: "$dynamicAnchor",
  schemaType: "string",
  code: (cxt) => dynamicAnchor(cxt, cxt.schema),
}

export function dynamicAnchor(cxt: KeywordCxt, anchor: string): void {
  // Resource entry binds anchors independently of keyword evaluation order.
  cxt.it.schemaEnv.root.dynamicAnchors[anchor] = true
}

export default def
