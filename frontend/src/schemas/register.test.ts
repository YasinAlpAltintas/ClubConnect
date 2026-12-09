import { describe, expect, it } from 'vitest'
import { displayNameOf, registerSchema } from './register'

const base = { firstName: 'Ada', lastName: 'Lovelace', acceptPrivacy: true }

describe('registerSchema', () => {
  it('accepts a valid registration', () => {
    const result = registerSchema.safeParse({ ...base,
      email: 'you@example.com',
      password: 'Secret12',
    })
    expect(result.success).toBe(true)
  })

  it('rejects a missing email with the required key', () => {
    const result = registerSchema.safeParse({ ...base, email: '', password: 'Secret12' })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]).toMatchObject({ path: ['email'], message: 'required' })
  })

  it('rejects a malformed email with the email_invalid key', () => {
    const result = registerSchema.safeParse({ ...base,
      email: 'not-an-email',
      password: 'Secret12',
    })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]).toMatchObject({
      path: ['email'],
      message: 'email_invalid',
    })
  })

  it('rejects a too-long email with the email_invalid key', () => {
    const result = registerSchema.safeParse({ ...base,
      email: `${'a'.repeat(255)}@example.com`,
      password: 'Secret12',
    })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]?.message).toBe('email_invalid')
  })

  it('rejects a short password with the password_min key', () => {
    const result = registerSchema.safeParse({ ...base,
      email: 'a@b.co',
      password: 'a1b',
    })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]).toMatchObject({
      path: ['password'],
      message: 'password_min',
    })
  })

  it('rejects a password without a letter', () => {
    const result = registerSchema.safeParse({ ...base,
      email: 'a@b.co',
      password: '12345678',
    })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]?.message).toBe('password_letter')
  })

  it('rejects a password without a digit', () => {
    const result = registerSchema.safeParse({ ...base,
      email: 'a@b.co',
      password: 'abcdefgh',
    })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]?.message).toBe('password_digit')
  })

  it('accepts an 8-character password with a letter and a digit', () => {
    const result = registerSchema.safeParse({ ...base,
      email: 'a@b.co',
      password: 'a1234567',
    })
    expect(result.success).toBe(true)
  })

  it('requires a first and last name and the privacy consent (INC-70)', () => {
    const result = registerSchema.safeParse({ email: 'you@example.com', password: 'Secret12', firstName: ' ', lastName: '', acceptPrivacy: false })
    if (result.success) throw new Error('expected failure')
    const byPath = Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]))
    expect(byPath).toMatchObject({ firstName: 'required', lastName: 'required', acceptPrivacy: 'privacy_required' })
  })

  it('limits each name to 60 characters, so the display name fits 120', () => {
    const result = registerSchema.safeParse({ ...base, firstName: 'a'.repeat(61), email: 'you@example.com', password: 'Secret12' })
    if (result.success) throw new Error('expected failure')
    expect(result.error.issues[0]).toMatchObject({ path: ['firstName'], message: 'name_max' })
  })

  it('builds the display name from the trimmed first and last name', () => {
    expect(displayNameOf({ firstName: '  Ada ', lastName: ' Lovelace ' })).toBe('Ada Lovelace')
  })
})
