/** Downloads that start before the code that needs them has arrived. */
const under = new Map<string, Promise<Response>>()

export const typeUrl = (id: string) => `${import.meta.env.BASE_URL}type/${id}.json`

export const ahead = (url: string) => {
  const got = fetch(url)
  // Whoever takes it deals with a failure. Until then it is not an unhandled one.
  got.catch(() => {})
  under.set(url, got)
}

export const take = (url: string) => {
  const got = under.get(url) ?? fetch(url)
  under.delete(url)
  return got
}
