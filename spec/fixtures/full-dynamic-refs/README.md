# Reference-resolution fixtures

The regression matrix reuses `dynamicRef.json` and `recursiveRef.json` from the repository's existing JSON-Schema-Test-Suite submodule. The normal JSON Schema runner also exercises both drafts with `fullDynamicRefs` enabled, without the legacy reference-related skips.

`recursiveRef-extra.json` adds cases for `$recursiveAnchor` in subschemas, which the suite does not have.

The OpenAPI document and schema-base fixtures are the published 3.1 schemas dated 2025-11-23; their dialect and vocabulary schemas are dated 2024-11-10. See <https://spec.openapis.org/oas/>. The OpenAPI license is included as `LICENSE-openapi`.

The focused tests inline the minimal reproduction of <https://github.com/ajv-validator/ajv/issues/1745>, a generic template, and an OpenAPI document. Both valid and invalid instances are tested to avoid mistaking permissive validation for correct reference resolution.
