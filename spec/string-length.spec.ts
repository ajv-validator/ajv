import _Ajv from "./ajv"
import type Ajv from ".."
import chai from "./chai"
chai.should()

describe("minLength and maxLength", () => {
  const emoji = "😀" // 1 character, length 2
  const loneSurrogate = "\uD83D" // 1 character, length 1

  const strings: [string, number][] = [
    ["", 0],
    ["a", 1],
    ["abcd", 4],
    [emoji, 1],
    [emoji.repeat(4), 4],
    [emoji + "ab", 3],
    [loneSurrogate, 1],
    [loneSurrogate + emoji, 2],
    [emoji + loneSurrogate, 2],
  ]

  const ajvs: Ajv[] = [
    new _Ajv({$data: true}),
    new _Ajv({$data: true, allErrors: true}),
    new _Ajv({$data: true, code: {optimize: false}}),
  ]

  it("should count characters, not code units", () => {
    ajvs.forEach((ajv) => {
      for (let limit = 0; limit <= 9; limit++) {
        const min = ajv.compile({type: "string", minLength: limit})
        const max = ajv.compile({type: "string", maxLength: limit})
        strings.forEach(([str, count]) => {
          min(str).should.equal(count >= limit)
          max(str).should.equal(count <= limit)
        })
      }
    })
  })

  it("should count characters with $data limits", () => {
    ajvs.forEach((ajv) => {
      const properties = {limit: {type: "integer"}}
      const min = ajv.compile({
        type: "object",
        properties: {...properties, str: {type: "string", minLength: {$data: "1/limit"}}},
      })
      const max = ajv.compile({
        type: "object",
        properties: {...properties, str: {type: "string", maxLength: {$data: "1/limit"}}},
      })
      strings.forEach(([str, count]) => {
        for (let limit = 0; limit <= 9; limit++) {
          min({str, limit}).should.equal(count >= limit)
          max({str, limit}).should.equal(count <= limit)
        }
        min({str}).should.equal(true)
        max({str}).should.equal(true)
      })
    })
  })
})
