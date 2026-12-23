# JTD forms with empty schemas

## Problem

JTD validation of the `elements`, `properties`, `optionalProperties` and `values` forms, and parsing of the `properties` form, differ from RFC 8927 and docs/json-type-definition.md when a member schema or the `properties` member is empty (`{}`).

## Change

The forms are validated and parsed as RFC 8927 requires for every member schema:

| Schema | Validated or parsed |
|---|---|
| `{elements: {}}` | data is an array, or null with `nullable` |
| `{properties: {a: {}}}` | property `a` is present |
| `properties` or `optionalProperties` with `additionalProperties: true`, whose members are all `{}` or absent | data is an object, or null with `nullable`; required properties are present |
| `{values: {}}` | keywords after the form, such as `union` in `metadata`, are applied to objects |
| `compileParser({properties: {}})` | the parser is compiled |

- `lib/vocabularies/jtd/elements.ts`: the early return for an empty item schema is removed; in the array branch, `valid` is set to `true` for an empty item schema and to the result of the item validation otherwise.
- `lib/vocabularies/jtd/values.ts`: the separate branch for an empty value schema is removed; for an object, `valid` is set to `true` for an empty value schema and to the result of the value validation otherwise.
- `lib/vocabularies/jtd/properties.ts`: the early return for empty members with `additionalProperties: true` is removed; presence is checked for all required properties; empty schemas of optional properties are skipped as before.
- `lib/compile/jtd/parse.ts`: the check of required properties is generated only when the form has required properties.

```mermaid
flowchart LR
  subgraph "elements, values"
    E{"null with nullable?"} -->|no| A{"array (elements), object (values)?"}
    A -->|no| EX[error]
    A -->|yes| ES{"member schema {}?"}
    ES -->|yes| EV["valid: later keywords applied"]
    ES -->|no| EI["validate members"]
  end
  subgraph properties
    P{"object, or null with nullable?"} -->|no| PX[error]
    P -->|yes| R["required: present, then validate if schema is not {}"]
    R --> O["optional with schema not {}: validate if present"]
    O --> D["additionalProperties: false: no other properties"]
  end
```

## Cost

Generated code is unchanged for every schema outside the table: compilation adds no step, and validation and parsing run the same code.

## Tests

`spec/jtd_empty_schema_tests.json` holds cases in the format of `tests/validation.json` of json-typedef-spec. The validation, serialization and parsing suites of `spec/jtd-schema.spec.ts` run them with the official cases; validation runs on 16 Ajv instances (the combinations of `allErrors`, `inlineRefs` and code options, each also as standalone code), comparing error paths with `allErrors`. `spec/issues/1949_jtd_empty_values.spec.ts` checks a `union` in `metadata` after an empty `values` form.
