import type {CodeKeywordDefinition, ErrorObject, KeywordErrorDefinition} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import {
  checkReportMissingProp,
  checkMissingProp,
  reportMissingProp,
  propertyInData,
  noPropertyInData,
  protoNames,
  allSchemaProperties,
} from "../code"
import {_, str, nil, not, stringify, Name, Code} from "../../compile/codegen"
import {checkStrictMode} from "../../compile/util"

export type RequiredError = ErrorObject<
  "required",
  {missingProperty: string},
  string[] | {$data: string}
>

const error: KeywordErrorDefinition = {
  message: ({params: {missingProperty}}) => str`must have required property '${missingProperty}'`,
  params: ({params: {missingProperty}}) => _`{missingProperty: ${missingProperty}}`,
}

const def: CodeKeywordDefinition = {
  keyword: "required",
  type: "object",
  schemaType: "array",
  $data: true,
  error,
  code(cxt: KeywordCxt) {
    const {gen, schema, schemaCode, data, $data, it} = cxt
    const {opts} = it
    if (!$data && schema.length === 0) return
    const useLoop = schema.length >= opts.loopRequired
    let checkedNames: string[] = useLoop || $data ? [] : schema
    let loopNames = schemaCode as Code
    if (useLoop && !opts.ownProperties) {
      checkedNames = protoNames(opts).filter((p) => (schema as string[]).includes(p))
      if (checkedNames.length) {
        const names = (schema as string[]).filter((p) => !checkedNames.includes(p))
        loopNames = gen.scopeValue(
          "schema",
          opts.code.source === true ? {ref: names, code: stringify(names)} : {ref: names}
        )
      }
    }
    if (it.allErrors) allErrorsMode()
    else exitOnErrorMode()

    if (opts.strictRequired) {
      const props = new Set(allSchemaProperties(cxt.parentSchema.properties))
      const {definedProperties} = cxt.it
      for (const requiredKey of schema) {
        if (!props.has(requiredKey) && !definedProperties.has(requiredKey)) {
          const schemaPath = it.schemaEnv.baseId + it.errSchemaPath
          const msg = `required property "${requiredKey}" is not defined at "${schemaPath}" (strictRequired)`
          checkStrictMode(it, msg, it.opts.strictRequired)
        }
      }
    }

    function allErrorsMode(): void {
      for (const prop of checkedNames) {
        checkReportMissingProp(cxt, prop)
      }
      if (useLoop || $data) cxt.block$data(nil, loopAllRequired)
    }

    function exitOnErrorMode(): void {
      const missing = gen.let("missing")
      if (checkedNames.length) {
        gen.if(checkMissingProp(cxt, checkedNames, missing))
        reportMissingProp(cxt, missing)
        gen.else()
      }
      if (useLoop || $data) {
        const valid = gen.let("valid", true)
        cxt.block$data(valid, () => loopUntilMissing(missing, valid))
        cxt.ok(valid)
      }
    }

    function loopAllRequired(): void {
      gen.forOf("prop", loopNames, (prop) => {
        cxt.setParams({missingProperty: prop})
        gen.if(noPropertyInData(gen, data, prop, opts), () => cxt.error())
      })
    }

    function loopUntilMissing(missing: Name, valid: Name): void {
      cxt.setParams({missingProperty: missing})
      gen.forOf(
        missing,
        loopNames,
        () => {
          gen.assign(valid, propertyInData(gen, data, missing, opts))
          gen.if(not(valid), () => {
            cxt.error()
            gen.break()
          })
        },
        nil
      )
    }
  },
}

export default def
