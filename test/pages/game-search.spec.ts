import { describe, expect, it, vi } from 'vitest'
import { buttonNamed, eventually, openApp, watchPage } from './app'

const names: Record<string, string> = { 1: 'Cataclysm', 2: 'Catan' }

// BoardGameGeek, answering each search when the test says so
function boardGameGeek() {
  const answers: Record<string, () => void> = {}
  const bggSearch = vi.fn(
    ({ query }: { query: string }) =>
      new Promise((resolve) => {
        const items = Object.entries(names)
          .filter(([, name]) => name.toLowerCase().includes(query))
          .map(([id, name]) => ({ id, name, yearpublished: null }))
        answers[query] = () => resolve({ items })
      })
  )
  const bggThing = vi.fn(({ ids }: { ids: string[] }) => ({
    items: ids.map((id) => ({ id, name: names[id], description: '' })),
  }))
  return { answers, callables: { bggSearch, bggThing } }
}

async function openSearch(callables: object, button = 'Add game') {
  const app = await openApp('/gamecollection', { callables: { ...callables } })
  await eventually(() => buttonNamed(button).click())
  const input = await eventually(() => app.get('.v-autocomplete input'))
  await input.trigger('focus')
  return { app, input }
}

const listed = () =>
  [...document.querySelectorAll('.search-result-item')].map((item) =>
    item.textContent?.trim()
  )

describe('adding a game', () => {
  it('stays quiet when the search is left empty', async () => {
    const seen = watchPage()
    const { callables } = boardGameGeek()
    const { input } = await openSearch(callables)

    await input.trigger('blur')

    await eventually(() => expect(seen()).toContain('Board game search'))
    expect(callables.bggThing).not.toHaveBeenCalled()
  })

  it('searches what was typed last, whichever answer comes first', async () => {
    const { answers, callables } = boardGameGeek()
    const { input } = await openSearch(callables)

    await input.setValue('cata')
    await eventually(() => expect(answers).toHaveProperty('cata'))
    await input.setValue('catan')
    await eventually(() => expect(answers).toHaveProperty('catan'))
    answers.catan!()
    answers.cata!()
    await input.trigger('blur')

    await eventually(() => expect(listed()).toHaveLength(1))
    expect(listed()[0]).toContain('Catan')
  })

  it('lists what it finds after the user has left the input', async () => {
    const { answers, callables } = boardGameGeek()
    const { input } = await openSearch(callables)

    await input.setValue('catan')
    await input.trigger('blur')
    await eventually(() => answers.catan!())

    await eventually(() => expect(listed()).toHaveLength(1))
  })

  it('finds a game to rate as well', async () => {
    const { answers, callables } = boardGameGeek()
    const { input } = await openSearch(callables, 'Rate')

    await input.setValue('catan')
    await eventually(() => answers.catan!())

    await eventually(() =>
      expect(document.querySelector('[role=option]')?.textContent).toBe('Catan')
    )
  })

  it('searches short names', async () => {
    const { callables } = boardGameGeek()
    const { input } = await openSearch(callables)

    await input.setValue('go')

    await eventually(() =>
      expect(callables.bggSearch).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'go' })
      )
    )
  })
})
