import { fileURLToPath } from 'node:url'
import { startServer } from './server.ts'

const { url } = await startServer({
  databaseFile: fileURLToPath(new URL('../data/dev.db', import.meta.url)),
  migrationsDir: fileURLToPath(new URL('../drizzle', import.meta.url)),
  port: 3001,
  // o Vite encaminha /api para cá, mas a Origin continua sendo a dele
  allowedOrigins: ['http://localhost:5173'],
})

console.log(`Servidor em ${url}`)
