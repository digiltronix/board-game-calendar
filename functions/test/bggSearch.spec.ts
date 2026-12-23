import { expect, it, vi } from 'vitest'
import { bggSearch } from '../src/index'

it.each([
  ['go', '1'],
  ['catan', null],
])('asks BGG for "%s" with exact=%s', async (query, exact) => {
  vi.stubEnv('BGG_API_KEY', 'test-key')
  const fetch = vi.fn(
    async (_url: string) =>
      new Response(
        '<items><item type="boardgame" id="7"><name value="Go"/></item></items>'
      )
  )
  vi.stubGlobal('fetch', fetch)

  const result = await bggSearch.run({
    data: { query, type: 'boardgame' },
  } as never)

  const asked = new URL(fetch.mock.calls[0]![0]).searchParams
  expect(asked.get('query')).toBe(query)
  expect(asked.get('exact')).toBe(exact)
  expect(result.items).toMatchObject([{ id: '7', name: 'Go' }])
})
