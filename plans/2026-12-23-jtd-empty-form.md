# JTD forms with empty schemas

## Problem

JTD validation of the `elements`, `properties` and `optionalProperties` forms differs from RFC 8927 when a member schema is empty (`{}`).

## Change

The forms are validated as RFC 8927 requires for every member schema:

| Schema | Validated |
|---|---|
| `{elements: {}}` | data is an array, or null with `nullable` |
| `{properties: {a: {}}}` | property `a` is present |
| `properties` or `optionalProperties` with `additionalProperties: true`, whose members are all `{}` or absent | data is an object, or null with `nullable`; required properties are present |

- `lib/vocabularies/jtd/elements.ts`: the early return for an empty item schema is removed; in the array branch, `valid` is set to `true` for an empty item schema and to the result of the item validation otherwise.
- `lib/vocabularies/jtd/properties.ts`: the early return for empty members with `additionalProperties: true` is removed; presence is checked for all required properties; empty schemas of optional properties are skipped as before.

```mermaid
flowchart LR
  subgraph elements
    E{"null with nullable?"} -->|no| A{"array?"}
    A -->|no| EX[error]
    A -->|yes| ES{"item schema {}?"}
    ES -->|no| EI[validate items]
  end
  subgraph properties
    P{"object, or null with nullable?"} -->|no| PX[error]
    P -->|yes| R["required: present, then validate if schema is not {}"]
    R --> O["optional with schema not {}: validate if present"]
    O --> D["additionalProperties: false: no other properties"]
  end
```

## Cost

Generated code is unchanged for every schema outside the table: compilation adds no step, and validation runs the same code.

## Tests

`spec/jtd_empty_schema_tests.json` holds cases in the format of `tests/validation.json` of json-typedef-spec. The validation suite of `spec/jtd-schema.spec.ts` runs them with the official cases: on 16 Ajv instances (the combinations of `allErrors`, `inlineRefs` and code options, each also as standalone code), comparing error paths with `allErrors`.
