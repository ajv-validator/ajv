import type {CodeKeywordDefinition} from "../../types"
import {checkStrictMode} from "../../compile/util"

const def: CodeKeywordDefinition = {
  keyword: "$recursiveAnchor",
  schemaType: "boolean",
  code(cxt) {
    if (!cxt.schema) checkStrictMode(cxt.it, "$recursiveAnchor: false is ignored")
  },
}

export default def
