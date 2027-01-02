import type {CodeKeywordDefinition, ErrorObject, KeywordErrorDefinition} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {checkDataTypes, getSchemaTypes, DataType} from "../../compile/validate/dataType"
import {_, str, Name} from "../../compile/codegen"
import {useFunc, emptyObj} from "../../compile/util"
import equal from "../../runtime/equal"

export type UniqueItemsError = ErrorObject<
  "uniqueItems",
  {i: number; j: number} | {duplicates: number[]},
  boolean | {$data: string}
>

const error: KeywordErrorDefinition = {
  message: ({params}) =>
    "duplicates" in params
      ? str`must NOT have duplicate items`
      : str`must NOT have duplicate items (items ## ${params.j} and ${params.i} are identical)`,
  params: ({params}) =>
    "duplicates" in params
      ? _`{duplicates: ${params.duplicates}}`
      : _`{i: ${params.i}, j: ${params.j}}`,
}

const def: CodeKeywordDefinition = {
  keyword: "uniqueItems",
  type: "array",
  schemaType: "boolean",
  $data: true,
  error,
  code(cxt: KeywordCxt) {
    const {gen, data, $data, schema, parentSchema, schemaCode, it} = cxt
    if (!$data && !schema) return
    const valid = gen.let("valid")
    const itemTypes = parentSchema.items ? getSchemaTypes(parentSchema.items) : []
    cxt.block$data(valid, validateUniqueItems, _`${schemaCode} === false`)
    cxt.ok(valid)

    function validateUniqueItems(): void {
      const i = gen.let("i", _`${data}.length`)
      const j = gen.let("j")
      cxt.setParams({i, j})
      gen.assign(valid, true)
      gen.if(_`${i} > 1`, () => {
        if (it.allErrors) {
          if (canOptimize()) loopAllScalar(i)
          else loopAll(i, j)
        } else {
          const loop = canOptimize() ? loopN : loopN2
          loop(i, j)
        }
      })
    }

    function loopAllScalar(i: Name): void {
      const item = gen.name("item")
      const wrongType = checkDataTypes(itemTypes, item, it.opts.strictNumbers, DataType.Wrong)
      const indices = gen.const("indices", itemTypes.includes("string") ? emptyObj(gen) : _`{}`)
      gen.for(_`;${i}--;`, () => {
        gen.let(item, _`${data}[${i}]`)
        gen.if(wrongType, _`continue`)
        if (itemTypes.length > 1) gen.if(_`typeof ${item} == "string"`, _`${item} += "_"`)
        gen.if(
          _`Array.isArray(${indices}[${item}])`,
          () => gen.code(_`${indices}[${item}].push(${i})`),
          () => gen.assign(_`${indices}[${item}]`, _`[${i}]`)
        )
      })
      const groups = gen.const(
        "groups",
        _`Object.values(${indices}).sort((a, b) => b[b.length - 1] - a[a.length - 1])`
      )
      gen.forOf("duplicates", groups, (duplicates) =>
        gen.if(_`${duplicates}.length > 1`, () => {
          gen.code(_`${duplicates}.reverse()`)
          cxt.setParams({duplicates})
          cxt.error()
          gen.assign(valid, false)
        })
      )
    }

    function loopAll(i: Name, j: Name): void {
      const eql = useFunc(gen, equal)
      const outer = gen.name("outer")
      const processed = gen.const("processed", _`[]`)
      const duplicates = gen.let("duplicates")
      cxt.setParams({duplicates})
      gen.label(outer).for(_`;${i}--;`, () =>
        gen.if(_`${processed}[${i}]`, _`continue`, () => {
          gen.assign(duplicates, _`[]`)
          gen.for(_`${j} = ${i}; ${j}--;`, () =>
            gen.if(_`${eql}(${data}[${i}], ${data}[${j}])`, () => {
              gen.code(_`${duplicates}.push(${j})`)
              gen.code(_`${processed}[${j}] = true`)
            })
          )
          gen.if(_`${duplicates}.length`, () => {
            gen.code(_`${duplicates}.unshift(${i})`)
            gen.code(_`${duplicates}.reverse()`)
            gen.code(_`${processed}[${i}] = true`)
            cxt.error()
            gen.assign(valid, false)
          })
        })
      )
    }

    function canOptimize(): boolean {
      return itemTypes.length > 0 && !itemTypes.some((t) => t === "object" || t === "array")
    }

    function loopN(i: Name, j: Name): void {
      const item = gen.name("item")
      const wrongType = checkDataTypes(itemTypes, item, it.opts.strictNumbers, DataType.Wrong)
      // without strings, no key can be "__proto__", and {} is faster for number keys
      const indices = gen.const("indices", itemTypes.includes("string") ? emptyObj(gen) : _`{}`)
      gen.for(_`;${i}--;`, () => {
        gen.let(item, _`${data}[${i}]`)
        gen.if(wrongType, _`continue`)
        if (itemTypes.length > 1) gen.if(_`typeof ${item} == "string"`, _`${item} += "_"`)
        gen
          .if(_`typeof ${indices}[${item}] == "number"`, () => {
            gen.assign(j, _`${indices}[${item}]`)
            cxt.error()
            gen.assign(valid, false).break()
          })
          .code(_`${indices}[${item}] = ${i}`)
      })
    }

    function loopN2(i: Name, j: Name): void {
      const eql = useFunc(gen, equal)
      const outer = gen.name("outer")
      gen.label(outer).for(_`;${i}--;`, () =>
        gen.for(_`${j} = ${i}; ${j}--;`, () =>
          gen.if(_`${eql}(${data}[${i}], ${data}[${j}])`, () => {
            cxt.error()
            gen.assign(valid, false).break(outer)
          })
        )
      )
    }
  },
}

export default def
