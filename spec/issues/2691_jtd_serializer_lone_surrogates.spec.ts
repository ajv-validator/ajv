import Ajv from '../../lib/jtd';
import assert = require('assert');

describe('JTD serializer with lone surrogates', () => {
  it('escapes lone surrogates in string values', () => {
    const ajv = new Ajv();
    const serialize = ajv.compileSerializer({properties: {s: {type: 'string'}}});
    const json = serialize({s: '\ud800x\udc00\ud83d\ude00'});
    assert.strictEqual(json, '{"s":"\\ud800x\\udc00\ud83d\ude00"}');
    assert.deepStrictEqual(JSON.parse(json), {s: '\ud800x\udc00\ud83d\ude00'});
  });

  it('escapes lone surrogates in discriminator tags', () => {
    const ajv = new Ajv();
    const serialize = ajv.compileSerializer({
      discriminator: 'tag',
      mapping: {'\ud800': {properties: {s: {type: 'string'}}}}
    });
    const json = serialize({tag: '\ud800', s: 'x'});
    assert.strictEqual(json, '{"tag":"\\ud800","s":"x"}');
  });
});
