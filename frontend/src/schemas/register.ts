import { z } from 'zod'

/** First and last name together form the display name, which the server allows up to 120 characters (INC-70). */
const nameField = z.string({ error: 'required' }).trim().min(1, 'required').max(60, 'name_max')

export const registerSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  email: z
    .string({ error: 'required' })
    .min(1, 'required')
    .max(254, 'email_invalid')
    .regex(/^[^@\s]+@[^@\s]+$/, 'email_invalid'),
  password: z
    .string({ error: 'required' })
    .min(8, 'password_min')
    .regex(/[A-Za-z]/, 'password_letter')
    .regex(/[0-9]/, 'password_digit'),
  acceptPrivacy: z.boolean().refine((accepted) => accepted, 'privacy_required'),
})

export type RegisterInput = z.infer<typeof registerSchema>

/** The display name sent to the server: "First Last". */
export function displayNameOf(input: Pick<RegisterInput, 'firstName' | 'lastName'>): string {
  return `${input.firstName.trim()} ${input.lastName.trim()}`.trim()
}
