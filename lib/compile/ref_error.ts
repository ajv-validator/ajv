import {resolveUrl, resolveRefUrl, normalizeId, getFullPath} from "./resolve"
import type {UriResolver} from "../types"

export default class MissingRefError extends Error {
  readonly missingRef: string
  readonly missingSchema: string

  constructor(resolver: UriResolver, baseId: string, ref: string, msg?: string) {
    super(msg || `can't resolve reference ${ref} from id ${baseId}`)
    try {
      this.missingRef =
        resolveRefUrl(resolver, baseId, ref) ??
        resolveUrl(resolver, baseId, resolver.serialize(resolver.parse(ref)))
      this.missingSchema = normalizeId(getFullPath(resolver, this.missingRef))
    } catch {
      this.missingRef = normalizeId(ref)
      this.missingSchema = this.missingRef.split("#")[0]
    }
  }
}
