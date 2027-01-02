// Escapes property name as JSON pointer segment.
// The checks make it faster, as most property names have nothing to escape
export default function escapeKey(key: string): string {
  if (key.includes("~")) key = key.replace(/~/g, "~0")
  return key.includes("/") ? key.replace(/\//g, "~1") : key
}

// the function itself and not `require`, so that standalone code does not depend on Ajv
escapeKey.code =
  'function(key){if(key.indexOf("~")!==-1)key=key.replace(/~/g,"~0");' +
  'return key.indexOf("/")===-1?key:key.replace(/\\//g,"~1")}'
