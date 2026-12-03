import { z } from '@hono/zod-openapi'

import { UserSchema } from '../user/user.entity.ts'

export const RegisterSchema = z.object({
  username: z.string().min(1).max(100).openapi({ example: 'johndoe' }),
  email: z.string()
    .trim()
    .toLowerCase()
    .pipe(z.email())
    .openapi({ example: 'john@example.com' }),
  password: z.string().min(8).max(128).openapi({ example: 'secret123' }),
}).openapi('Register')

export const LoginSchema = z.object({
  email: z.string()
    .trim()
    .toLowerCase()
    .pipe(z.email())
    .openapi({ example: 'john@example.com' }),
  password: z.string().min(1).max(128).openapi({ example: 'secret123' }),
}).openapi('Login')

export const AuthResponseSchema = z.object({
  token: z.string().openapi({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' }),
  user: UserSchema,
}).openapi('AuthResponse')

export type Register = z.infer<typeof RegisterSchema>
export type Login = z.infer<typeof LoginSchema>
export type AuthResponse = z.infer<typeof AuthResponseSchema>
