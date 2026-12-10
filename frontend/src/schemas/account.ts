import { z } from 'zod'

/** Same rules as registration and the server (INC-59). */
const passwordRules = z
  .string({ error: 'required' })
  .min(8, 'password_min')
  .regex(/[A-Za-z]/, 'password_letter')
  .regex(/[0-9]/, 'password_digit')

export const nameSchema = z.object({
  displayName: z.string({ error: 'required' }).trim().min(1, 'required').max(120, 'name_max'),
})

export const emailSchema = z.object({
  newEmail: z
    .string({ error: 'required' })
    .trim()
    .min(1, 'required')
    .max(254, 'email_invalid')
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'email_invalid'),
  currentPassword: z.string({ error: 'required' }).min(1, 'required'),
})

export const passwordSchema = z
  .object({
    currentPassword: z.string({ error: 'required' }).min(1, 'required'),
    newPassword: passwordRules,
    confirmPassword: z.string({ error: 'required' }).min(1, 'required'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'password_mismatch' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'password_same' })

export type NameInput = z.infer<typeof nameSchema>
export type EmailInput = z.infer<typeof emailSchema>
export type PasswordInput = z.infer<typeof passwordSchema>
