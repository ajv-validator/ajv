import type Ajv from "../dist/core"
import _Ajv from "./ajv"
import _Ajv2019 from "./ajv2019"
import _Ajv2020 from "./ajv2020"
import getAjvInstances from "./ajv_instances"
import {withStandalone} from "./ajv_standalone"
import * as jsonSchemaTest from "json-schema-test"
import options from "./ajv_options"
import {afterError, afterEach} from "./after_test"
import ajvFormats from "ajv-formats"
import * as draft6MetaSchema from "../dist/refs/json-schema-draft-06.json"
import * as failing from "./json-schema-failing.json"
import {toHash} from "../dist/compile/util"
import chai from "./chai"
import * as fs from "fs"
import * as path from "path"

const REMOTES_DIR = path.join(__dirname, "JSON-Schema-Test-Suite/remotes")
const DRAFT_DIR = /^(draft|v1$)/

function getRemotes(draftDir: string): Record<string, unknown> {
  const remotes: Record<string, unknown> = {}
  addDir("", true)
  addDir(draftDir, false)
  return remotes

  function addDir(dir: string, root: boolean): void {
    for (const entry of fs.readdirSync(path.join(REMOTES_DIR, dir), {withFileTypes: true})) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!(root && DRAFT_DIR.test(entry.name))) addDir(rel, false)
      } else if (entry.name.endsWith(".json")) {
        remotes[`http://localhost:1234/${rel}`] = JSON.parse(
          fs.readFileSync(path.join(REMOTES_DIR, rel), "utf8")
        )
      }
    }
  }
}

const FAILING = failing as Record<string, SkippedTestCases>

const SKIP_FORMATS = ["idn-email", "idn-hostname", "iri", "iri-reference"]
const SKIP_FORMAT_TESTS = SKIP_FORMATS.map((f) => `optional/format/${f}`)
const SKIP_DRAFT7 = ["optional/content", "optional/float-overflow", ...SKIP_FORMAT_TESTS]

runTest({
  instances: getAjvInstances(_Ajv, options, {
    meta: false,
    strict: false,
    ignoreKeywordsWithRef: true,
  }),
  draft: 6,
  tests: skipTestCases(skipTestCases(require("./_json/draft6"), FAILING.draft6), {
    ref: {
      "$ref prevents a sibling $id from changing the base uri": [
        "$ref resolves to /definitions/base_foo, data does not validate",
        "$ref resolves to /definitions/base_foo, data validates",
      ],
    },
  }),
  remotes: getRemotes("draft6"),
  skip: ["optional/float-overflow"],
})

runTest({
  instances: getAjvInstances(_Ajv, options, {
    strict: false,
    ignoreKeywordsWithRef: true,
    formats: toHash(SKIP_FORMATS),
  }),
  draft: 7,
  tests: skipTestCases(skipTestCases(require("./_json/draft7"), FAILING.draft7), {
    ref: {
      "$ref prevents a sibling $id from changing the base uri": [
        "$ref resolves to /definitions/base_foo, data does not validate",
        "$ref resolves to /definitions/base_foo, data validates",
      ],
    },
  }),
  remotes: getRemotes("draft7"),
  skip: SKIP_DRAFT7,
})

for (const fullDynamicRefs of [false, true]) {
  runTest({
    instances: getAjvInstances(_Ajv2019, options, {
      fullDynamicRefs,
      strict: false,
      formats: toHash(SKIP_FORMATS),
    }),
    draft: 2019,
    tests: skipTestCases(skipTestCases(require("./_json/draft2019"), FAILING.draft2019), {
      recursiveRef: fullDynamicRefs
        ? {}
        : {
            "$recursiveRef with no $recursiveAnchor in the initial target schema resource": [
              "leaf node matches: recursion uses the inner schema",
              "leaf node does not match: recursion uses the inner schema",
            ],
          },
      unevaluatedProperties: {
        "unevaluatedProperties with if/then/else, then not defined": [
          "when if is false and has unevaluated properties",
        ],
      },
    }),
    remotes: getRemotes("draft2019-09"),
    skip: SKIP_DRAFT7,
  })

  runTest({
    instances: getAjvInstances(_Ajv2020, options, {
      fullDynamicRefs,
      strict: false,
      formats: toHash(SKIP_FORMATS),
    }),
    draft: 2020,
    tests: skipTestCases(skipTestCases(require("./_json/draft2020"), FAILING.draft2020), {
      dynamicRef: fullDynamicRefs
        ? {}
        : {
            "A $dynamicRef to a $dynamicAnchor in the same schema resource behaves like a normal $ref to an $anchor":
              ["An array of strings is valid"],
            "A $dynamicRef to an $anchor in the same schema resource behaves like a normal $ref to an $anchor":
              ["An array of strings is valid"],
            "A $dynamicRef resolves to the first $dynamicAnchor still in scope that is encountered when the schema is evaluated":
              ["An array of strings is valid"],
            "A $dynamicRef without anchor in fragment behaves identical to $ref": [
              "An array of numbers is valid",
            ],
            "A $dynamicRef with intermediate scopes that don't include a matching $dynamicAnchor does not affect dynamic scope resolution":
              ["An array of strings is valid"],
            "An $anchor with the same name as a $dynamicAnchor is not used for dynamic scope resolution":
              true,
            "A $dynamicRef without a matching $dynamicAnchor in the same schema resource behaves like a normal $ref to $anchor":
              true,
            "A $dynamicRef with a non-matching $dynamicAnchor in the same schema resource behaves like a normal $ref to $anchor":
              true,
            "A $dynamicRef that initially resolves to a schema with a matching $dynamicAnchor resolves to the first $dynamicAnchor in the dynamic scope":
              true,
            "A $dynamicRef that initially resolves to a schema without a matching $dynamicAnchor behaves like a normal $ref to $anchor":
              true,
            "multiple dynamic paths to the $dynamicRef keyword": [
              "number list with string values",
              "string list with number values",
            ],
            "after leaving a dynamic scope, it is not used by a $dynamicRef": true,
            "strict-tree schema, guards against misspelled properties": [
              "instance with misspelled field",
              "instance with correct field",
            ],
            "tests for implementation dynamic anchor and reference link": [
              "incorrect parent schema",
              "incorrect extended schema",
              "correct extended schema",
            ],
            "$ref and $dynamicAnchor are independent of order - $defs first": [
              "correct extended schema",
            ],
            "$ref and $dynamicAnchor are independent of order - $ref first": [
              "correct extended schema",
            ],
            "$ref to $dynamicRef finds detached $dynamicAnchor": true,
            "$dynamicRef points to a boolean schema": ["follow $dynamicRef to a false schema"],
            "$dynamicRef skips over intermediate resources - direct reference": [
              "integer property passes",
            ],
            "$dynamicRef avoids the root of each schema, but scopes are still registered": true,
          },
      "optional/dynamicRef": fullDynamicRefs
        ? {}
        : {
            "$dynamicRef skips over intermediate resources - pointer reference across resource boundary":
              ["integer property passes"],
          },
      unevaluatedItems: {
        ...(fullDynamicRefs ? {} : {"unevaluatedItems with $dynamicRef": true}),
        "unevaluatedItems depends on adjacent contains": [
          "contains passes, second item is not evaluated",
        ],
        "unevaluatedItems depends on multiple nested contains": [
          "7 not evaluated, fails unevaluatedItems",
        ],
        "unevaluatedItems and contains interact to control item dependency relationship": [
          "only b's are invalid",
          "only c's are invalid",
          "only b's and c's are invalid",
          "only a's and c's are invalid",
        ],
      },
      unevaluatedProperties: {
        ...(fullDynamicRefs ? {} : {"unevaluatedProperties with $dynamicRef": true}),
        "unevaluatedProperties with if/then/else, then not defined": [
          "when if is false and has unevaluated properties",
        ],
      },
    }),
    remotes: getRemotes("draft2020-12"),
    skip: [...SKIP_DRAFT7, "optional/format-assertion"],
  })
}

interface TestSuite {
  name: string
  test: any[]
}

interface SchemaTest {
  instances: Ajv[]
  draft: number
  tests: TestSuite[]
  skip?: string[]
  remotes?: Record<string, any>
}

function runTest({instances, draft, tests, skip = [], remotes = {}}: SchemaTest) {
  for (const ajv of instances) {
    ajv.opts.code.source = true
    if (draft === 6) {
      ajv.addMetaSchema(draft6MetaSchema)
      ajv.opts.defaultMeta = "http://json-schema.org/draft-06/schema#"
    }
    for (const id in remotes) ajv.addSchema(remotes[id], id)
    ajvFormats(ajv)
  }

  jsonSchemaTest(withStandalone(instances), {
    description: `JSON-Schema Test Suite draft-${draft}${
      instances[0].opts.fullDynamicRefs ? " (fullDynamicRefs)" : ""
    }: ${instances.length} ajv instances with different options`,
    suites: {tests},
    only: [],
    skip,
    assert: chai.assert,
    afterError,
    afterEach,
    cwd: __dirname,
    hideFolder: `draft${draft}/`,
    timeout: 30000,
  })
}

interface SkippedTestCases {
  [suite: string]: {
    [test: string]: string[] | true
  }
}

function skipTestCases(suites: TestSuite[], skipCases: SkippedTestCases): TestSuite[] {
  suites = JSON.parse(JSON.stringify(suites))
  for (const suiteName in skipCases) {
    const suite = suites.find(({name}) => name === suiteName)
    if (!suite) throw new Error(`test suite ${suiteName} not found`)
    for (const testName in skipCases[suiteName]) {
      const test = suite.test.find(({description}) => description === testName)
      if (!test) {
        throw new Error(`test ${testName} not found in suite ${suiteName}`)
      }
      const skippedCases = skipCases[suiteName][testName]
      suite.test.forEach((t) => {
        if (t.description === testName) {
          if (skippedCases === true) {
            t.skip = true
          } else {
            t.tests.forEach((testCase: any) => {
              if (skippedCases.includes(testCase.description)) {
                testCase.skip = true
              }
            })
          }
        }
      })
    }
  }
  return suites
}
