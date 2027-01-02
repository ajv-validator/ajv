export default function escapeKey(key: string): string {
  if (key.includes("~")) key = key.replace(/~/g, "~0")
  return key.includes("/") ? key.replace(/\//g, "~1") : key
}

escapeKey.code =
  'function(key){if(key.indexOf("~")!==-1)key=key.replace(/~/g,"~0");' +
  'return key.indexOf("/")===-1?key:key.replace(/\\//g,"~1")}'
