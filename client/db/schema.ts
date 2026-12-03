import { index, jsonb, pgTable, text, timestamp, uuid, boolean } from 'drizzle-orm/pg-core'

export const resumes = pgTable('resumes', {
  id: uuid().defaultRandom().primaryKey(),
  ownerId: uuid('owner_id').notNull(),
  title: text().notNull().default('Untitled Resume'),
  public: boolean().notNull().default(false),
  content: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  photoKey: text('photo_key'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('resumes_owner_updated_idx').on(table.ownerId, table.updatedAt.desc())])
