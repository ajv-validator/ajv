import type {CodeKeywordDefinition, KeywordErrorDefinition} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {_, str, operators} from "../../compile/codegen"
import {useFunc} from "../../compile/util"
import ucs2length from "../../runtime/ucs2length"

const error: KeywordErrorDefinition = {
  message({keyword, schemaCode}) {
    const comp = keyword === "maxLength" ? "more" : "fewer"
    return str`must NOT have ${comp} than ${schemaCode} characters`
  },
  params: ({schemaCode}) => _`{limit: ${schemaCode}}`,
}

const def: CodeKeywordDefinition = {
  keyword: ["maxLength", "minLength"],
  type: "string",
  schemaType: "number",
  $data: true,
  error,
  code(cxt: KeywordCxt) {
    const {keyword, data, schemaCode, it} = cxt
    const isMax = keyword === "maxLength"
    const op = isMax ? operators.GT : operators.LT
    const strLen = _`${data}.length`
    if (it.opts.unicode === false) {
      cxt.fail$data(_`${strLen} ${op} ${schemaCode}`)
      return
    }
    // a character is 1 or 2 code units, so most strings pass without counting characters
    const mayFail = isMax ? _`${strLen} > ${schemaCode}` : _`${strLen} < 2 * ${schemaCode}`
    const len = _`${useFunc(cxt.gen, ucs2length)}(${data})`
    cxt.fail$data(_`${mayFail} && ${len} ${op} ${schemaCode}`)
  },
}

export default def
