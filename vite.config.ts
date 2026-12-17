import {defineConfig} from 'vite'
import {attachRooms} from './server/rooms'

export default defineConfig({
  plugins:[{
    name:'private-tables',
    configureServer({ httpServer }) { if(httpServer) attachRooms(httpServer) },
    configurePreviewServer({ httpServer }) { attachRooms(httpServer) },
  }],
})
