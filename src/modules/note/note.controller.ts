import { OpenAPIHono } from '@hono/zod-openapi'

import { NoteService } from './note.service.ts'
import { NoteSchema, NotesSchema, NoteCreateSchema, NoteUpdateSchema, type Note } from './note.entity.ts'
import { CreateRouteUtil, IdParamSchema } from '../../utils/route.util.ts'
import type { AppEnv } from '../../middleware/auth.middleware.ts'
import { authMiddleware } from '../../middleware/auth.middleware.ts'

const app = new OpenAPIHono<AppEnv>()

const noteRoute = new CreateRouteUtil(['Note'], [{ BearerAuth: [] }])

app.use('*', authMiddleware)

app.openapi(
  noteRoute.createRouteUtil({
    method: 'get',
    path: '/',
    responseSchema: NotesSchema,
  }),
  async (c) => {
    const notes = await NoteService.getAllNotes(c.get('user').sub)
    return c.json(notes, 200)
  })

app.openapi(
  noteRoute.createRouteUtil({
    method: 'post',
    path: '/',
    requestSchema: NoteCreateSchema,
    responseSchema: NoteSchema,
    status: 201,
  }),
  async (c) => {
    const body = c.req.valid('json')
    const note: Note = await NoteService.createNote(body, c.get('user').sub)
    return c.json(note, 201)
  })

app.openapi(
  noteRoute.createRouteUtil({
    method: 'get',
    path: '/{id}',
    paramsSchema: IdParamSchema,
    responseSchema: NoteSchema,
  }),
  async (c) => {
    const { id } = c.req.valid('param')
    const note: Note = await NoteService.getNoteById(id, c.get('user').sub)
    return c.json(note, 200)
  })

app.openapi(
  noteRoute.createRouteUtil({
    method: 'put',
    path: '/{id}',
    paramsSchema: IdParamSchema,
    requestSchema: NoteUpdateSchema,
    responseSchema: NoteSchema,
  }),
  async (c) => {
    const { id } = c.req.valid('param')
    const body = c.req.valid('json')
    const note: Note = await NoteService.updateNote(id, c.get('user').sub, body)
    return c.json(note, 200)
  })

app.openapi(
  noteRoute.createRouteUtil({
    method: 'delete',
    path: '/{id}',
    paramsSchema: IdParamSchema,
    responseSchema: NoteSchema,
  }),
  async (c) => {
    const { id } = c.req.valid('param')
    const note: Note = await NoteService.deleteNote(id, c.get('user').sub)
    return c.json(note, 200)
  })

export default app
