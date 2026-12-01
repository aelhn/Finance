// npm run dev : serveur Vite puis Electron branché dessus ; fermer la fenêtre arrête tout.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const server = await createServer()
await server.listen()
const electron = createRequire(import.meta.url)('electron') // chemin de l'exécutable
spawn(electron, ['.', '--dev'], { stdio: 'inherit' }).on('exit', async (code) => {
  await server.close()
  process.exit(code ?? 0)
})
