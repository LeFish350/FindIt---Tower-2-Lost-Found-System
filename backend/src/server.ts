import { createApp } from './app.js'
import { openStore } from './store.js'

const port = Number(process.env.PORT || 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT tidak valid.')

const store = await openStore()
try {
  const app = await createApp(store)
  const server = app.listen(port, () => console.log(`FindIt API aktif di port ${port}`))
  server.on('error', async error => {
    console.error(error.message)
    await store.close()
    process.exitCode = 1
  })
  const stop = () => server.close(async () => { await store.close() })
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
} catch (error) {
  await store.close()
  throw error
}
