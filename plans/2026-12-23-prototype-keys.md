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

## Change

A map keyed by data is created from one shared object without a prototype, so that only entries set by validation
are found in it.

| File | Change |
|---|---|
| lib/compile/util.ts | `emptyHash(gen)`: code `Object.create(obj)`, with `obj = Object.create(null)` in the external scope; the tracker of evaluated properties created with it at its three creation sites |
| lib/vocabularies/validation/uniqueItems.ts | the index of seen items created with `emptyHash` when the item types include `string`; `{}` for number, integer, boolean and null items |
| docs/options.md | `ownProperties`: the option also restricts the presence checks of keywords to own properties |
| spec/issues/prototype_named_keys.spec.ts | each site with every `Object.prototype` member name as a data key |

```mermaid
flowchart LR
  key["data key: toString"] --> map{"map created with"}
  map -- "{} (before)" --> proto["Object.prototype.toString found"] --> wrong["key treated as evaluated or seen"]
  map -- "Object.create(obj) (after)" --> own["only entries set by validation"] --> right["key evaluated or seen only when recorded"]
```

## Related

- Deep equality, used by `uniqueItems`, `enum` and `const` (#2624): changed separately, as it replaces the
  `fast-deep-equal` dependency.
- JTD `compileParser`: #2614.
