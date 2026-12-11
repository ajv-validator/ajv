import type {
  CodeKeywordDefinition,
  ErrorObject,
  KeywordErrorDefinition,
  AnySchema,
} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {_, str, not, Name, Code} from "../../compile/codegen"
import {alwaysValidSchema, evaluatedItemsToName, Type} from "../../compile/util"

export type UnevaluatedItemsError = ErrorObject<"unevaluatedItems", {limit: number}, AnySchema>

const error: KeywordErrorDefinition = {
  message: ({params: {len}}) => str`must NOT have more than ${len} items`,
  params: ({params: {len}}) => _`{limit: ${len}}`,
}

const def: CodeKeywordDefinition = {
  keyword: "unevaluatedItems",
  type: "array",
  schemaType: ["boolean", "object"],
  error,
  code(cxt: KeywordCxt) {
    const {gen, schema, data, it} = cxt
    const {items} = it
    if (items === true) return
    const len = gen.const("len", _`${data}.length`)
    if (items === undefined || typeof items == "number") {
      const prefix = items || 0
      if (schema === false) {
        cxt.setParams({len: prefix})
        cxt.fail(_`${len} > ${prefix}`)
      } else if (typeof schema == "object" && !alwaysValidSchema(it, schema)) {
        const valid = gen.var("valid", _`${len} <= ${prefix}`)
        gen.if(not(valid), () => validateItems(valid, prefix))
        cxt.ok(valid)
      }
    } else {
      const evaluated = items instanceof Name ? items : evaluatedItemsToName(gen, items)
      if (schema === false) {
        const valid = gen.let("valid", true)
        const limit = gen.let("limit", 0)
        gen.forRange("i", 0, len, (i) =>
          gen.if(
            unevaluated(evaluated, i),
            () => gen.assign(valid, false),
            () => gen.code(_`${limit}++`)
          )
        )
        cxt.setParams({len: limit})
        cxt.fail(not(valid))
      } else if (typeof schema == "object" && !alwaysValidSchema(it, schema)) {
        const valid = gen.var("valid", true)
        gen.forRange("i", 0, len, (i) =>
          gen.if(unevaluated(evaluated, i), () => {
            cxt.subschema({keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num}, valid)
            if (!it.allErrors) gen.if(not(valid), () => gen.break())
          })
        )
        cxt.ok(valid)
      }
    }
    it.items = true

    function validateItems(valid: Name, from: number): void {
      gen.forRange("i", from, len, (i) => {
        cxt.subschema({keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num}, valid)
        if (!it.allErrors) gen.if(not(valid), () => gen.break())
      })
    }

    function unevaluated(evaluated: Name, i: Name): Code {
      return _`${evaluated} !== true && (typeof ${evaluated} == "number" ? ${i} >= ${evaluated} : !${evaluated} || !${evaluated}[${i}])`
    }
  },
}

export default def
