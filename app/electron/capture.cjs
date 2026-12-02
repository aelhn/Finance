// Captures 1920 × 1080 de l'appli avec les données de démo (README, vérification des écrans) : npm run screenshots
// (après npm run build). Sans pont Electron, l'appli charge les données inventées de demo.ts, en mémoire.
// SHOTS='[["nom",{"page":"operations"}]]' pour ne prendre que certaines captures ; OUT=dossier pour les écrire ailleurs.
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const out = process.env.OUT || path.join(__dirname, '..', '..', 'docs', 'screenshots')
const shots = process.env.SHOTS ? JSON.parse(process.env.SHOTS) : [
  ['accueil', { page: 'accueil' }],
  ['operations', { page: 'operations' }],
  ['budget', { page: 'budget' }],
  ['recurrents', { page: 'recurrents' }],
  ['entreprise', { page: 'entreprise' }],
  ['investissement', { page: 'investissement', tab: 'portfolio' }],
  ['simulation', { page: 'investissement', tab: 'simulation' }],
  ['capital', { page: 'capital' }],
  ['dettes', { page: 'dettes' }],
  ['comptes', { page: 'comptes' }],
  ['parametres', { page: 'parametres' }],
  ['operations-nouvelle', { page: 'operations', dialog: 'new' }],
]

app.on('window-all-closed', () => {}) // ne pas quitter entre deux captures
app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true })
  for (const [name, query] of shots) {
    const win = new BrowserWindow({ width: 1920, height: 1080, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } })
    win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log(name, e.message) })
    // Captures figées : sans animation (squelette, apparitions, montants qui défilent), comme avec « réduire les animations ».
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { query })
    await win.webContents.insertCSS('*, *::before, *::after { animation: none !important; transition: none !important }')
    await new Promise((r) => setTimeout(r, 2500))
    // Windows borne la fenêtre à l'écran utile : 1920 × 1040 sur un écran 1080p avec barre des tâches, proche de l'appli
    // maximisée (qui a aussi sa barre de titre). Les écrans doivent tenir dans cette hauteur.
    fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG())
    win.destroy()
  }
  app.quit()
})
