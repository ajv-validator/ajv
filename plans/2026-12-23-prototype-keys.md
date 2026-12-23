# Data keys named like Object.prototype members

## Problem

Validation results depend on whether a data key is the name of an `Object.prototype` member, such as
`__proto__`, `constructor`, `toString` or `hasOwnProperty`:

- `unevaluatedProperties` accepts such keys when evaluated properties are tracked at run time, with
  `patternProperties`, `dependentSchemas`, `anyOf`, `oneOf`, `if` or `$ref`, also with `ownProperties: true`. The
  tracker is created as `{}` (lib/compile/util.ts:131, 139, 162) and read as `props[key]`
  (lib/vocabularies/unevaluated/unevaluatedProperties.ts:72). #2685
- `uniqueItems` with scalar item types including `string` accepts a repeated `"__proto__"`, and with several item
  types a repeated `"__proto_"`, which the suffix `"_"` of string items turns into `"__proto__"`. The index of seen
  items is created as `{}` (lib/vocabularies/validation/uniqueItems.ts:49), and `indices["__proto__"] = i` is
  ignored. #2696
- `unevaluatedProperties` accepts such keys after `$ref` to a schema that is being compiled, `$dynamicRef` and
  `$recursiveRef`. The evaluated properties of the called function are read at run time as its record
  `validate.evaluated.props`, a plain object, and used as the tracker (lib/vocabularies/core/ref.ts:112-113,
  lib/compile/util.ts:108).
- `format` with `$data` in standalone code with ajv-formats accepts such format names, or throws `TypeError` for
  `hasOwnProperty`. The formats object of ajv-formats, a plain object, is read as `formats[name]`
  (lib/vocabularies/format/format.ts:43-47).

## Change

A map keyed by data is created from one shared object without a prototype, so that only entries set by validation
are found in it.

| File | Change |
|---|---|
| lib/compile/util.ts | `emptyHash(gen)`: code `Object.create(obj)`, with `obj = Object.create(null)` in the external scope; the tracker of evaluated properties created with it at its three creation sites |
| lib/vocabularies/validation/uniqueItems.ts | the index of seen items created with `emptyHash` when the item types include `string`; `{}` for number, integer, boolean and null items |
| lib/compile/index.ts | the static record of evaluated properties, `validate.evaluated.props`, created without a prototype, also in standalone code |
| lib/compile/util.ts, lib/vocabularies/core/ref.ts | `sharedEvaluatedProps(gen, ps)`: the variable that holds the evaluated properties of a called function, read at run time, is marked as shared at compile time |
| lib/compile/util.ts | `writableProps(gen, props)`: before properties are added to a shared variable in `mergeNames` and `mergeToName`, its value is copied into an object created with `emptyHash`, so that the record of the called function is kept unchanged by validation |
| lib/vocabularies/applicator/patternProperties.ts | `copySharedProps(gen, props)`: an object in a shared variable copied before the loop that records matching properties; the tracker created only when evaluated properties are tracked (option `unevaluated`), so that the code for draft-07 is unchanged |
| lib/vocabularies/format/format.ts | with `$data`, the formats object of standalone code is a copy without a prototype, created once in the module scope |
| docs/options.md | `ownProperties`: the option also restricts the presence checks of keywords to own properties, except for a property with a `default` with the option `useDefaults` |
| spec/issues/prototype_named_keys.spec.ts | each site with every `Object.prototype` member name as a data key |
| spec/issues/referenced_evaluated_properties.spec.ts | the record of evaluated properties of a schema referenced by `$ref` and by `$dynamicRef`, before and after a validation that evaluates more properties with `if`, `then`, `properties`, `patternProperties`, `anyOf` and `allOf` |

```mermaid
flowchart LR
  key["data key: toString"] --> map{"map created with"}
  map -- "{} (before)" --> proto["Object.prototype.toString found"] --> wrong["key treated as evaluated or seen"]
  map -- "Object.create(obj) (after)" --> own["only entries set by validation"] --> right["key evaluated or seen only when recorded"]
  formats["ajv-formats object in standalone code"] -- "Object.assign into Object.create(null) (after)" --> added["only formats of ajv-formats found"]
```

```mermaid
flowchart TD
  call["$ref to a schema being compiled, $dynamicRef, $recursiveRef"] --> read["props = validate.evaluated.props, marked as shared"]
  record["static record, created without a prototype"] -.-> read
  read --> next{"next use of props"}
  next -- "unevaluatedProperties reads props[key]" --> done["record read without a copy"]
  next -- "mergeNames, mergeToName, patternProperties add properties" --> copy["props = Object.assign(Object.create(obj), props)"] --> write["properties added to the copy"]
```

## Related

- Deep equality, used by `uniqueItems`, `enum` and `const` (#2624): changed separately, as it replaces the
  `fast-deep-equal` dependency.
- JTD `compileParser`: #2614.
