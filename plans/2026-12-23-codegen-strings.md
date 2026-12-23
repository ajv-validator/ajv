# Strings in generated code

## Problem

- `CodeGen.object` writes string keys without quotes: an object with the key `foo-bar` is not valid JavaScript. ajv-errors uses the property names of `errorMessage` as such keys.
- `CodeGen.object` writes a pair of equal strings, `["foo", "foo"]`, as the shorthand `{foo}`, a reference to the variable `foo`.
- With `code.source` or `code.process`, the comment `/*# sourceURL=<$id> */` ends at the first `*/` of the `$id`.

## Change

| File | Change |
|---|---|
| lib/compile/codegen/index.ts | `object`: a string key is written as a JSON string, with its value |
| lib/compile/validate/index.ts | `funcSourceUrl`: in the JSON string of the `$id`, `*/` is written as `*\/` |
| spec/codegen.spec.ts | `object` with string keys, with and without `es5` |
| spec/keyword.spec.ts | a `code` keyword that generates an object with keys from its schema |
| spec/options/options_code.spec.ts | the sourceURL comment for an `$id` with `*/`, with `code.source` and `code.process` |
| spec/standalone.spec.ts | the same in standalone code |

`object` keys:

| Key | Value | Written as |
|---|---|---|
| `Name` | the same `Name` | `key` |
| `Name` | the same `Name`, `es5` | `key:key` |
| `Name` | other | `key:value` |
| string | any | `"key":value` |

The string key `__proto__` keeps its semantics: `"__proto__":value` and the former `__proto__:value` are the same property definition.

Generated code of core is unchanged, except the sourceURL comment for an `$id` with `*/`: core passes only `Name` keys to `object`.

```mermaid
flowchart LR
  K[key] --> T{type}
  T -->|Name| S{"value is the same Name<br>and not es5"}
  S -->|yes| SH["key"]
  S -->|no| N["key:value"]
  T -->|string| Q["&quot;key&quot;:value"]
```

```mermaid
flowchart LR
  I["$id"] --> J["JSON string"] --> E["*/ written as *\/"] --> C["/*# sourceURL=... */"]
```
