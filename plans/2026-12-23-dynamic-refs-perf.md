# Dynamic references: cost of `fullDynamicRefs`

## Problem

With `fullDynamicRefs: true` (#2669):

- A `$ref` target is compiled as a separate function when its schema resource contains a `$dynamicAnchor`,
  also when the target contains no reference keywords (lib/compile/index.ts:260). Every 2020-12 meta-schema,
  the OpenAPI 3.1 document schema and the OpenAPI dialect contain `$dynamicAnchor: "meta"`.
- The dynamic scope of a resource entered inside an array loop is built for every item
  (lib/compile/dynamic.ts:25-42), also when the code generated for the item does not use it.
- A recursive tree is validated at about half the speed of master. Scopes are created with
  `Object.create(null)`, which V8 keeps in dictionary mode, and the target of a `$dynamicRef` is looked up for
  every item (lib/vocabularies/dynamic/dynamicRef.ts:74-79).
- Compilation was measured with `validateSchema: false`. With the default `validateSchema: true`, each schema
  is validated against its meta-schema in the new mode.
- docs/options.md omits the `$ref` changes made by the option. docs/guide/combining-schemas.md:122 attributes
  the root-only `$recursiveAnchor` to draft 2019-09, whose §8.2.4.2.2 names the outermost schema with
  `$recursiveAnchor: true` in the dynamic scope.
- The option matrix of spec/full-dynamic-refs.spec.ts omits `ownProperties`, which changes the loop that copies
  the scope.
- A reference to the root schema, such as `$recursiveRef: "#"`, `$dynamicRef: "#"` or a `$dynamicRef` to a root
  `$dynamicAnchor`, is resolved through the schema registered under the root's ID (lib/compile/index.ts:282). It
  fails with `addUsedSchema: false`, and in an anonymous root it resolves to the anonymous schema added last.
- An inlined target is compiled with the base URI and dynamic scope of the referencing schema. A macro keyword in
  a target from another resource resolves its references against the referencing resource, and a custom keyword
  receives the referencing scope, so the result depends on `inlineRefs`.
- `$recursiveAnchor: true` outside resource roots is ignored, and at a resource root it applies whenever the
  resource is entered, also through a JSON pointer into it. 2019-09 §8.2.4.2.2 applies the outermost schema
  with `$recursiveAnchor: true` in the dynamic scope, and its base URI.

## Changes

| File | Change |
|---|---|
| lib/compile/index.ts | `resolveRef`: a target is inlined only in the schema resource of the referencing schema, when `inlineRef(schema, true)` and `inlineRefs` admit it; resolutions are cached in `root.refs` per referencing resource; `resolve`: a reference to the root's ID resolves to the root schema |
| lib/compile/dynamic.ts | `enterDynamicResource`: the scope of each entry site is kept in a function-scoped variable and built once per call of the generated function; a new scope is created from a shared null-prototype object; a schema with `$recursiveAnchor: true`, a resource root included, binds the root of its schema resource when evaluation reaches it |
| lib/compile/resolve.ts | `$recursiveAnchor` is not indexed among the anchors bound on entry into a resource |
| lib/vocabularies/dynamic/dynamicRef.ts | the target selected by a `$dynamicRef` is kept in a function-scoped variable and looked up once per call of the generated function |
| docs/options.md | the `$ref` changes listed; the paragraph about item loops removed |
| docs/guide/combining-schemas.md | `$recursiveAnchor` in any subschema on the evaluation path; the async exclusion |
| spec/fixtures/full-dynamic-refs/recursiveRef-extra.json | three groups for `$recursiveAnchor` outside resource roots |
| spec/full-dynamic-refs.spec.ts | a test for each change; `ownProperties` in the option matrix |

With the option off, the generated code is identical to master's.

```mermaid
flowchart LR
  target["$ref target"] --> res{"in the resource of the referencing schema?"}
  res -- no --> fn[separate function]
  res -- yes --> kw{"reference or anchor keywords in the target?"}
  kw -- yes --> fn
  kw -- no --> limit{"admitted by inlineRefs?"}
  limit -- yes --> inline[inlined into the referencing function]
  limit -- no --> fn
```

```mermaid
flowchart LR
  ref[reference resolved to a URI] --> root{"URI = ID of the root schema?"}
  root -- yes --> target[root schema]
  root -- no --> registry[schema registered under the URI, or its JSON pointer]
```

```mermaid
flowchart TD
  entry[entry into a resource with dynamic anchors] --> built{"scope of this site built in this call?"}
  recursive["schema with $recursiveAnchor: true, anchor = root of its resource"] --> built
  built -- yes --> use[keywords of the resource use the stored scope]
  built -- no --> bound{"each anchor bound in the enclosing scope?"}
  bound -- yes --> keep[stored scope = enclosing scope]
  bound -- no --> copy[stored scope = copy of the enclosing scope with the unbound anchors]
  keep --> use
  copy --> use
```

```mermaid
flowchart TD
  ref["$dynamicRef to a dynamic anchor"] --> selected{"target selected in this call?"}
  selected -- yes --> call[call the stored target]
  selected -- no --> bound{"anchor bound in the scope?"}
  bound -- yes --> scoped[stored target = bound validator]
  bound -- no --> static[stored target = static target]
  scoped --> call
  static --> call
```

## Measurement

Builds: master f177fe32 (its lib/ is identical to c486d29d), fix/full-dynamic-refs b7b11aab, this branch; each
with the option off, the two branches also with the option on.

Workloads, all with `Ajv2020`:

| Workload | Schema | Data |
|---|---|---|
| object | object schema without references | one object |
| refs | static `$ref`s to `$defs`, one of them recursive | a person with three friends |
| tree | `$dynamicAnchor: "node"` at the root, `$dynamicRef: "#node"` in `items` | trees of 3 and 364 nodes |
| openapi | OpenAPI 3.1 document schema (fixture) | an OpenAPI document |
| schema-base | OpenAPI 3.1 schema-base with its dialect and vocabulary (fixtures) | the same document |
| openapi-large, schema-base-large | as openapi and schema-base | the document with 100 more component schemas |
| generic | generic binding of spec/full-dynamic-refs.spec.ts | ten strings |
| item-resource | `items: {$id: "item", $dynamicAnchor: "item", type: "integer"}` | 200,000 integers |
| meta | 2020-12 meta-schema | the OpenAPI document schema |

Measured values:

| Value | Unit |
|---|---|
| validation of valid data | validations per second |
| `compile()` with `validateSchema: true`, on an instance with the compiled meta-schema | ms |
| `compile()` with `validateSchema: false` | ms |
| compilation of the 2020-12 meta-schema on a new instance | ms |

Method:

- One job of the fork's CI builds the three builds and measures each value in a new Node.js process.
- Each round measures every build and option for one workload and value in a shuffled order; the job runs
  several rounds.
- Each value is reported as the median over rounds with its range. Two builds are compared by the per-round
  ratio: its median, minimum and maximum. A ratio whose range includes 1 is reported as no measurable
  difference; a median within 8% of 1 is reported as build variation, the largest median seen for
  workloads whose generated code is unchanged.
- Each candidate change is built and measured as a separate build in one run; a change is kept when it
  passes the tests and its gain exceeds both limits.
- Validation results are checked against expected results; a wrong result is reported in place of a speed
  comparison.

Off-path identity: the standalone code of master and of this branch, with the option omitted and `false`, is
compared byte for byte. Schemas: the JSON-Schema-Test-Suite schemas of draft-07, 2019-09 and 2020-12, their
meta-schemas, the OpenAPI fixtures and the JTD validation suite, each under twelve option sets.

Root reference fix: with the option on, the standalone code of the same schemas and of the benchmark workloads
is compared between the commits before and after the fix; the benchmark is repeated if it differs.

Bundle sizes: `npm run bundle` for each build; raw, minified and gzip sizes.

The scripts and the workflow are on the branch ep/dynamic-refs-perf-ci of evgeny-simplex/ajv.
