type Items = true | number | boolean[] | undefined

export default function mergeEvaluatedItems(to: Items, from: Items): Items {
  if (to === true || from === true) return true
  if (from === undefined) return to
  if (to === undefined) return from
  if (typeof to == "number" && typeof from == "number") return to > from ? to : from
  const len = Math.max(itemsLength(to), itemsLength(from))
  const items: boolean[] = []
  for (let i = 0; i < len; i++) items.push(isEvaluated(to, i) || isEvaluated(from, i))
  return items
}

function itemsLength(items: number | boolean[]): number {
  return typeof items == "number" ? items : items.length
}

function isEvaluated(items: number | boolean[], i: number): boolean {
  return typeof items == "number" ? i < items : i < items.length && items[i]
}

mergeEvaluatedItems.code = 'require("ajv/dist/runtime/evaluatedItems").default'
