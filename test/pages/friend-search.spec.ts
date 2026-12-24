import { describe, expect, it } from 'vitest'
import { ME, buttonNamed, eventually, openApp } from './app'

const profiles = {
  ann: {
    name: 'Ann Smith',
    queryableName: 'ann smith',
    queryableLastName: 'smith',
    queryablePhone: '9195550100',
  },
  bo: { name: 'Bo', queryableName: 'bo' },
  smitty: { name: 'Smitty', queryableName: 'smitty' },
  [ME]: {
    name: 'Me Smith',
    queryableName: 'me smith',
    queryableLastName: 'smith',
  },
}

async function openSearch() {
  const app = await openApp('/friends', { data: { profiles } })
  await eventually(() => buttonNamed('Add').click())
  const input = await eventually(() => app.get('input[type="text"]'))
  return { app, input }
}

const found = (app: Awaited<ReturnType<typeof openApp>>) =>
  app
    .findAll('.friend-item .v-list-item-title')
    .map((title) => title.text())
    .sort()

describe('searching for friends', () => {
  it.each([
    ['the start of a name', 'ann s', ['Ann Smith']],
    ['a last name, or a first name like it', 'Smit', ['Ann Smith', 'Smitty']],
    ['a two-letter name', 'Bo', ['Bo']],
    ['a phone number', '(919) 555-0100', ['Ann Smith']],
    ['a phone number with +1', '+1 919 555 0100', ['Ann Smith']],
  ])('finds %s', async (_, typed, names) => {
    const { app, input } = await openSearch()

    await input.setValue(typed)

    await eventually(() => expect(found(app)).toEqual(names))
  })

  it('says that nobody was found only after looking', async () => {
    const { app, input } = await openSearch()

    await input.setValue('zed')
    expect(app.text()).not.toContain('No matching person found')

    await eventually(() =>
      expect(app.text()).toContain('No matching person found')
    )
  })
})
