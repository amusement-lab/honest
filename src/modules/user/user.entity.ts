import { z } from '@hono/zod-openapi'

// `password` is deliberately not part of the public schema. It only ever exists
// on the row that `UserService.findByEmail()` returns for the login check.
export const UserSchema = z.object({
  id: z.uuid().openapi({ example: '550e8400-e29b-41d4-a716-446655440000' }),
  username: z.string().min(1).max(100).openapi({ example: 'johndoe' }),
  email: z.email().openapi({ example: 'john@example.com' }),
}).openapi('User')

export type User = z.infer<typeof UserSchema>
