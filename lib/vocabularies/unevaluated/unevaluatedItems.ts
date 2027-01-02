import type {
  CodeKeywordDefinition,
  ErrorObject,
  KeywordErrorDefinition,
  AnySchema,
} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {_, str, not, Name, Code} from "../../compile/codegen"
import {alwaysValidSchema, ItemIndicesName, Type} from "../../compile/util"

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
    if (it.items === true) return
    const len = gen.const("len", _`${data}.length`)
    if (it.items instanceof ItemIndicesName) {
      if (schema === false) failUnevaluated(it.items)
      else if (!alwaysValidSchema(it, schema)) validateUnevaluated(it.items)
      it.items = true
      return
    }
    let items: Name | number = it.items || 0
    if (items instanceof Name) {
      items = gen.const("items", _`${items} === true ? ${len} : ${items} || 0`)
    }
    if (schema === false) {
      cxt.setParams({len: items})
      cxt.fail(_`${len} > ${items}`)
    } else if (typeof schema == "object" && !alwaysValidSchema(it, schema)) {
      const valid = gen.var("valid", _`${len} <= ${items}`)
      gen.if(not(valid), () => validateItems(valid, items))
      cxt.ok(valid)
    }
    it.items = true

    function validateItems(valid: Name, from: Name | number): void {
      gen.forRange("i", from, len, (i) => {
        cxt.subschema({keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num}, valid)
        if (!it.allErrors) gen.if(not(valid), () => gen.break())
      })
    }

    function failUnevaluated(indices: Name): void {
      const unevaluated = gen.let("unevaluated")
      forUnevaluated(indices, (i) => gen.assign(unevaluated, i).break())
      cxt.setParams({len: unevaluated})
      cxt.fail(_`${unevaluated} !== undefined`)
    }

    function validateUnevaluated(indices: Name): void {
      const valid = gen.var("valid", true)
      forUnevaluated(indices, (i) => {
        cxt.subschema({keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num}, valid)
        if (!it.allErrors) gen.if(not(valid), () => gen.break())
      })
      cxt.ok(valid)
    }

    function forUnevaluated(indices: Name, body: (i: Name) => void): void {
      const isEvaluated = (i: Name): Code =>
        _`typeof ${indices} == "number" ? ${i} < ${indices} : ${indices} && ${indices}[${i}]`
      gen.if(_`${indices} !== true`, () =>
        gen.forRange("i", 0, len, (i) => gen.if(not(isEvaluated(i)), () => body(i)))
      )
    }
  },
}

export default def
