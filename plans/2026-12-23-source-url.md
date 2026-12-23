# Schema id in the sourceURL comment

## Problem

With the option `sourceCode` or `processCode`, the comment `/*# sourceURL=<$id> */` in the generated code ends at the first `*/` of the `$id`.

## Change

| File | Change |
|---|---|
| lib/dot/validate.jst | the `$id` is converted to a string, as before, and `*/` in it is written as `*\/` |
| spec/options/options_code.spec.js | the sourceURL comment for an `$id` with `*/`, with `sourceCode` and `processCode`, and for an `$id` that is not a string |

Generated code is unchanged for an `$id` without `*/`.

```mermaid
flowchart LR
  I["$id"] --> E["*/ written as *\/"] --> C["/*# sourceURL=... */"]
```
