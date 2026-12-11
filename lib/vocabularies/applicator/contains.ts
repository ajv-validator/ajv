import type {
  CodeKeywordDefinition,
  KeywordErrorDefinition,
  ErrorObject,
  AnySchema,
  AnySchemaObject,
} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {_, str, Name} from "../../compile/codegen"
import {alwaysValidSchema, checkStrictMode, mergeEvaluated, Type} from "../../compile/util"

export type ContainsError = ErrorObject<
  "contains",
  {minContains: number; maxContains?: number},
  AnySchema
>

const error: KeywordErrorDefinition = {
  message: ({params: {min, max}}) =>
    max === undefined
      ? str`must contain at least ${min} valid item(s)`
      : str`must contain at least ${min} and no more than ${max} valid item(s)`,
  params: ({params: {min, max}}) =>
    max === undefined ? _`{minContains: ${min}}` : _`{minContains: ${min}, maxContains: ${max}}`,
}

const def: CodeKeywordDefinition = {
  keyword: "contains",
  type: "array",
  schemaType: ["object", "boolean"],
  before: "uniqueItems",
  trackErrors: true,
  error,
  code(cxt: KeywordCxt) {
    const {gen, schema, parentSchema, data, it} = cxt
    const [min, max] = containsLimits(parentSchema, it.opts.next)
    const len = gen.const("len", _`${data}.length`)
    cxt.setParams({min, max})
    // With unevaluatedItems support, the indexes of the items matching
    // the contains schema are the annotation result, so they have to be
    // collected instead of marking every item as evaluated.
    const trackItems = it.opts.unevaluated && it.items !== true
    if (max === undefined && min === 0 && !trackItems) {
      checkStrictMode(it, `"minContains" == 0 without "maxContains": "contains" keyword ignored`)
      return
    }
    if (max !== undefined && min > max) {
      checkStrictMode(it, `"minContains" > "maxContains" is always invalid`)
      cxt.fail()
      return
    }
    if (alwaysValidSchema(it, schema)) {
      if (trackItems) it.items = true
      let cond = _`${len} >= ${min}`
      if (max !== undefined) cond = _`${cond} && ${len} <= ${max}`
      cxt.pass(cond)
      return
    }

    let evaluated: Name | undefined
    if (trackItems) {
      evaluated = mergeEvaluated.items(
        gen,
        {},
        it.items as Exclude<typeof it.items, true>,
        Name
      ) as Name
      it.items = evaluated
    } else {
      it.items = true
    }
    const valid = gen.name("valid")
    if (max === undefined && min === 1 && !trackItems) {
      validateItems(valid, () => gen.if(valid, () => gen.break()))
    } else if (min === 0) {
      gen.let(valid, true)
      if (max !== undefined || trackItems) {
        gen.if(_`${data}.length > 0`, validateItemsWithCount)
      }
    } else {
      gen.let(valid, false)
      validateItemsWithCount()
    }
    cxt.result(valid, () => cxt.reset())

    function validateItemsWithCount(): void {
      const schValid = gen.name("_valid")
      const count = gen.let("count", 0)
      validateItems(schValid, (i) =>
        gen.if(schValid, () => {
          if (evaluated) gen.assign(_`${evaluated}[${i}]`, true)
          checkLimits(count)
        })
      )
    }

    function validateItems(_valid: Name, block: (i: Name) => void): void {
      gen.forRange("i", 0, len, (i) => {
        cxt.subschema(
          {
            keyword: "contains",
            dataProp: i,
            dataPropType: Type.Num,
            compositeRule: true,
          },
          _valid
        )
        block(i)
      })
    }

    function checkLimits(count: Name): void {
      gen.code(_`${count}++`)
      if (max === undefined) {
        gen.if(_`${count} >= ${min}`, () => {
          gen.assign(valid, true)
          if (!trackItems) gen.break()
        })
      } else {
        gen.if(
          _`${count} > ${max}`,
          () => {
            gen.assign(valid, false)
            if (!trackItems) gen.break()
          },
          () => {
            if (min === 1 || min === 0) gen.assign(valid, true)
            else gen.if(_`${count} >= ${min}`, () => gen.assign(valid, true))
          }
        )
      }
    }
  },
}

function containsLimits(
  parentSchema: AnySchemaObject,
  next?: boolean
): [number, number | undefined] {
  if (!next) return [1, undefined]
  const {minContains, maxContains} = parentSchema as {
    minContains?: number
    maxContains?: number
  }
  return [minContains === undefined ? 1 : minContains, maxContains]
}

export default def
