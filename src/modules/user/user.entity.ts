import { z } from '@hono/zod-openapi'

/** Single source of truth for the authorization roles. */
export const USER_ROLES = ['admin', 'user'] as const
export const UserRoleSchema = z.enum(USER_ROLES)

export type UserRole = (typeof USER_ROLES)[number]

export const EmailSchema = z.string()
  .trim()
  .toLowerCase()
  .pipe(z.email())
  .openapi({ example: 'john@example.com' })

// `password` is deliberately not part of the public schema. It only ever exists
// on the row that `UserService.findByEmail()` returns for the login check.
export const UserSchema = z.object({
  id: z.uuid().openapi({ example: '550e8400-e29b-41d4-a716-446655440000' }),
  username: z.string().min(1).max(100).openapi({ example: 'johndoe' }),
  email: z.email().openapi({ example: 'john@example.com' }),
  role: UserRoleSchema.openapi({ example: 'user' }),
}).openapi('User')

export const UsersSchema = z.array(UserSchema).openapi('Users')

export const UserCreateSchema = z.object({
  username: z.string().min(1).max(100).openapi({ example: 'johndoe' }),
  email: EmailSchema,
  password: z.string().min(8).max(128).openapi({ example: 'secret123' }),
  role: UserRoleSchema.default('user').openapi({
    example: 'user',
    description: 'Admins may create other admins; defaults to user.',
  }),
}).openapi('CreateUser')

export const UserUpdateSchema = z.object({
  username: z.string().min(1).max(100).optional().openapi({ example: 'johndoe' }),
  email: EmailSchema.optional(),
  password: z.string().min(8).max(128).optional().openapi({ example: 'secret123' }),
  role: UserRoleSchema.optional().openapi({ example: 'admin' }),
}).openapi('UpdateUser')

export type User = z.infer<typeof UserSchema>
export type Users = z.infer<typeof UsersSchema>
export type UserCreate = z.infer<typeof UserCreateSchema>
export type UserUpdate = z.infer<typeof UserUpdateSchema>
