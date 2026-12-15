/** Throw an Error carrying the server's detail and the request ref, for a failed admin API call. */
export function fail(error: unknown, response: Response | undefined, verb: string): never {
  const ref = response?.headers?.get('x-request-id')
  const detail = (error as { detail?: unknown } | undefined)?.detail
  const message = typeof detail === 'string' ? detail : `${verb} failed (${response?.status ?? 'network'})`
  throw new Error(ref ? `${message} (ref ${ref})` : message)
}
