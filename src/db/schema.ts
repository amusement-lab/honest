import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

import { NOTE_STATUSES } from '../modules/note/note.entity.ts';
import { USER_ROLES } from '../modules/user/user.entity.ts';

export const users = sqliteTable('users', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  username: text('username', { length: 100 }).notNull(),
  email: text('email', { length: 255 }).notNull().unique(),
  password: text('password', { length: 255 }).notNull(),
  role: text('role', { enum: [...USER_ROLES] }).notNull().default('user'),
});

export const notes = sqliteTable(
  'notes',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    vendor: text('vendor').notNull(),
    name: text('name').notNull(),
    amount: integer('amount').notNull(),
    unit: text('unit').notNull(),
    price: integer('price').notNull(),
    category: text('category').notNull(),
    totalPrice: integer('total_price').notNull(),
    status: text('status', { enum: [...NOTE_STATUSES] }).notNull().default('pending'),
  },
  (table) => [
    index('notes_user_id_idx').on(table.userId),
    index('notes_date_idx').on(table.date),
    index('notes_category_idx').on(table.category),
  ],
);
