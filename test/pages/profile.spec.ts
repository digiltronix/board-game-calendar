import { getDatabase, ref, set } from 'firebase/database'
import { describe, expect, it } from 'vitest'
import { ME, buttonNamed, eventually, openApp, savedAt } from './app'

const data = () => ({
  users: {
    [ME]: { phoneNumber: '(919) 555-0100', address: '1 Main St', maxPeople: 6 },
  },
  profiles: {
    [ME]: {
      name: 'Jo',
      queryableName: 'jo',
      queryableEmail: 'player@example.com',
      queryablePhone: '9195550100',
    },
  },
})

async function editProfile(latency?: number) {
  const app = await openApp('/profile', { data: data(), latency })
  await eventually(() => buttonNamed('Edit').click())
  await eventually(() => app.get('form'))
  const field = (label: string) =>
    app.findAll('.v-input').find((input) => input.text().includes(label))!
  const type = (label: string, text: string) =>
    field(label).get('input, textarea').setValue(text)
  const save = async () => {
    buttonNamed('Save').click()
    await eventually(() => buttonNamed('Edit'))
  }
  return { type, save }
}

describe('editing the profile', () => {
  it('keeps every other field when the connection is slow', async () => {
    const { type, save } = await editProfile(2500)
    await type('Name', 'Jo New')
    await save()

    const { users, profiles } = data()
    expect(savedAt(`users/${ME}`)).toEqual(users[ME])
    expect(savedAt(`profiles/${ME}`)).toEqual({
      ...profiles[ME],
      name: 'Jo New',
      queryableName: 'jo new',
      queryableLastName: 'new',
    })
  })

  it('keeps what is being typed when another device saves meanwhile', async () => {
    const { type, save } = await editProfile()
    await type('Address', '2 Elm St')
    await set(ref(getDatabase(), `users/${ME}/maxPeople`), 8)
    await save()

    expect(savedAt(`users/${ME}`)).toMatchObject({
      address: '2 Elm St',
      maxPeople: 8,
    })
  })

  it('deletes cleared fields, and stops friends finding the old phone', async () => {
    const { type, save } = await editProfile()
    await type('Phone number', '')
    await type('Max people', '4')
    await save()

    expect(savedAt(`users/${ME}`)).toEqual({
      address: '1 Main St',
      maxPeople: 4,
    })
    expect(savedAt(`profiles/${ME}`)).not.toHaveProperty('queryablePhone')
  })
})
