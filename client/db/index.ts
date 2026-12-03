import { getDatabase } from '@netlify/database'
import { drizzle } from 'drizzle-orm/netlify-db'

function connect() {
  return drizzle({ client: getDatabase() })
}

let database: ReturnType<typeof connect> | undefined

export function getDb() {
  return database ??= connect()
}
