type ItemIndices = {[I in number]?: true}

type Items = true | number | ItemIndices | undefined

export default function mergeEvaluatedItems(to: Items, from: Items): Items {
  if (to === true || from === true) return true
  if (from === undefined) return to
  if (to === undefined) return from
  if (typeof to == "number" && typeof from == "number") return to > from ? to : from
  const items: ItemIndices = {}
  addItems(items, to)
  addItems(items, from)
  return items
}

function addItems(items: ItemIndices, from: number | ItemIndices): void {
  if (typeof from == "number") {
    for (let i = 0; i < from; i++) items[i] = true
  } else {
    Object.assign(items, from)
  }
}

mergeEvaluatedItems.code = 'require("ajv/dist/runtime/evaluatedItems").default'
