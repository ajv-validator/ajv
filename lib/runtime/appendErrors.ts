import type {ErrorObject} from "../types"

// Appending to the existing array keeps the time linear when many errors are collected
export default function appendErrors(errors: ErrorObject[], from: ErrorObject[]): ErrorObject[] {
  for (const err of from) errors.push(err)
  return errors
}

// the function itself and not `require`, so that standalone code with $ref does not depend on Ajv
appendErrors.code =
  "function(errors,from){for(var i=0;i<from.length;i++)errors.push(from[i]);return errors}"
