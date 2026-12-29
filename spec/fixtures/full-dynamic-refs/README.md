# Reference-resolution fixtures

The regression matrix reuses `dynamicRef.json` and `recursiveRef.json` from the repository's existing JSON-Schema-Test-Suite submodule. The normal JSON Schema runner also exercises both drafts with `dynamicRef: "full"`, without the legacy reference-related skips.

`recursiveRef-extra.json` adds cases for `$recursiveAnchor` in subschemas, which the suite does not have.

The OpenAPI 3.1 schemas are read from the submodule `spec/spec.openapis.org` (<https://github.com/OAI/spec.openapis.org>): the document and schema-base schemas dated 2026-11-05, and the dialect and meta schemas dated 2024-11-10 that they reference.

The focused tests inline the minimal reproduction of <https://github.com/ajv-validator/ajv/issues/1745>, a generic template, and an OpenAPI document. Both valid and invalid instances are tested to avoid mistaking permissive validation for correct reference resolution.
