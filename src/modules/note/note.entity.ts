import { z } from '@hono/zod-openapi'

/** Single source of truth for the note status vocabulary. */
export const NOTE_STATUSES = ['todo', 'done', 'pending'] as const
export const NoteStatusSchema = z.enum(NOTE_STATUSES)

export const NoteSchema = z.object({
  id: z.uuid().openapi({ example: '550e8400-e29b-41d4-a716-446655440000' }),
  userId: z.uuid().openapi({ example: '550e8400-e29b-41d4-a716-446655440001' }),
  date: z.iso.date().openapi({ example: '2024-01-15' }),
  vendor: z.string().min(1).openapi({ example: 'Vendor A' }),
  name: z.string().min(1).openapi({ example: 'Item Name' }),
  amount: z.int().positive().openapi({ example: 10 }),
  unit: z.string().min(1).openapi({ example: 'pcs' }),
  price: z.int().nonnegative().openapi({ example: 1000 }),
  category: z.string().min(1).openapi({ example: 'Electronics' }),
  totalPrice: z.int().nonnegative().openapi({ example: 10000 }),
  status: NoteStatusSchema.openapi({ example: 'pending' }),
}).openapi('Note')

export const NotesSchema = z.array(NoteSchema).openapi('Notes')
// `userId`, `status`, and `totalPrice` are server-owned: the owner comes from
// the JWT, the status is always forced to 'pending' on create, and the total is
// calculated from `amount * price`.
export const NoteCreateSchema = NoteSchema.omit({
  id: true,
  userId: true,
  status: true,
  totalPrice: true,
}).openapi('CreateNote')
export const NoteUpdateSchema = NoteSchema.omit({
  id: true,
  userId: true,
  totalPrice: true,
}).partial().openapi('UpdateNote')

export type Note = z.infer<typeof NoteSchema>
export type Notes = z.infer<typeof NotesSchema>
export type NoteCreate = z.infer<typeof NoteCreateSchema>
export type NoteUpdate = z.infer<typeof NoteUpdateSchema>
