import {Server} from 'node:http'
import {defineConfig} from 'vite'
import {attachRooms} from './server/rooms.ts'

export default defineConfig(({mode})=>({
  server: mode==='test'?{hmr:false,watch:null}:{watch:{ignored:['**/.cache/**','**/test-results/**','**/docs/preview/**']}},
  plugins:[{
    name:'private-tables',
    configureServer({ httpServer }) { if(httpServer instanceof Server) attachRooms(httpServer) },
    configurePreviewServer({ httpServer }) { if(httpServer instanceof Server) attachRooms(httpServer) },
  }],
}))
