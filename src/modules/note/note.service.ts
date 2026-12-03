import { HTTPException } from 'hono/http-exception'
import { and, eq } from 'drizzle-orm'

import { db } from '../../db/index.ts'
import { notes } from '../../db/schema.ts'
import type { NoteCreate, NoteUpdate } from './note.entity.ts'

class NoteService {
  static async getAllNotes(userId: string) {
    return await db.select().from(notes).where(eq(notes.userId, userId))
  }

  static async getNoteById(id: string, userId: string) {
    const result = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, userId)))
      .limit(1)

    if (result.length === 0) throw new HTTPException(
      404,
      { message: `Note with id ${id} is not found` }
    )

    return result[0]
  }

  static async createNote(note: NoteCreate, userId: string) {
    const result = await db.insert(notes).values({
      ...note,
      userId,
      status: 'pending',
    }).returning()

    return result[0]
  }

  static async updateNote(id: string, userId: string, updatedNote: NoteUpdate) {
    // `db.update().set({})` throws "No values to set", which would surface as a
    // 500. Reject an empty payload explicitly instead.
    if (Object.keys(updatedNote).length === 0) {
      throw new HTTPException(400, { message: 'No fields to update' })
    }

    const result = await db
      .update(notes)
      .set(updatedNote)
      .where(and(eq(notes.id, id), eq(notes.userId, userId)))
      .returning()

    if (result.length === 0) throw new HTTPException(
      404,
      { message: `Note with id ${id} is not found` }
    )

    return result[0]
  }

  static async deleteNote(id: string, userId: string) {
    const result = await db
      .delete(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, userId)))
      .returning()

    if (result.length === 0) throw new HTTPException(
      404,
      { message: `Note with id ${id} is not found` }
    )

    return result[0]
  }
}

export { NoteService }
