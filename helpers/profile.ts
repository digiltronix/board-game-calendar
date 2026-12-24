import { parsePhoneNumber } from 'awesome-phonenumber'

// A name as profiles/{uid} stores it: as shown, and as the friend search looks
// it up, by its beginning or by its last word. database.rules.json requires the
// three to agree, so always write them together. A null deletes the last name.
export function nameFields(input: string) {
  const name = input.trim()
  const words = name.toLowerCase().split(' ')
  return {
    name,
    queryableName: name.toLowerCase(),
    queryableLastName: words.length > 1 ? words.at(-1)! : null,
  }
}

// '+1 919 555 0100' and '9195550100' are both '(919) 555-0100'
export function nationalPhone(phone: string): string | null {
  return parsePhoneNumber(phone, { regionCode: 'US' }).number?.national ?? null
}

export function digitsOf(phone: string): string {
  return phone.replace(/\D/g, '')
}
