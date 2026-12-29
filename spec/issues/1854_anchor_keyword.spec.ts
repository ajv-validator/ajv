import _Ajv from "../ajv"
import _Ajv2019 from "../ajv2019"
import _Ajv2020 from "../ajv2020"
import chai from "../chai"
const {expect} = chai

describe("$anchor in strict mode (#1854)", () => {
  const schema = {
    type: "object",
    $anchor: "root",
    properties: {
      name: {$anchor: "name", type: "string"},
      alias: {$ref: "#name"},
    },
  }

  for (const [name, AjvClass] of [
    ["Ajv2019", _Ajv2019],
    ["Ajv2020", _Ajv2020],
  ] as const) {
    it(`${name} should accept $anchor and resolve references to it`, () => {
      const validate = new AjvClass().compile(schema)
      expect(validate({name: "a", alias: "b"})).to.equal(true)
      expect(validate({name: "a", alias: 1})).to.equal(false)
    })
  }

  it("Ajv (draft-07) should report $anchor as an unknown keyword", () => {
    expect(() => new _Ajv().compile(schema)).to.throw('strict mode: unknown keyword: "$anchor"')
  })
})
