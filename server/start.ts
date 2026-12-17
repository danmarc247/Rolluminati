import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { attachRooms } from './rooms'
import { createStaticHandler } from './static.ts'

const root = fileURLToPath(new URL('../dist', import.meta.url))
const server = createServer(createStaticHandler(root))
const disconnectRooms = attachRooms(server)
const port = Number(process.env.PORT ?? 4173)
const host = process.env.HOST ?? '0.0.0.0'

server.on('upgrade', (request, socket) => {
  if (request.url !== '/rolluminati-room') socket.destroy()
})
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    disconnectRooms()
    server.close()
  })
}
server.listen(port, host, () => {
  console.log(`Rolluminati listening on http://${host}:${port}`)
})
